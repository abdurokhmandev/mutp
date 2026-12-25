import mimetypes
import re
from pathlib import Path

from django.db import IntegrityError, transaction
from django.db.models import Count, Sum
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
from PIL import Image
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.core.utils import error_response, success_response
from apps.courses.models import Course, Enrollment
from apps.courses.permissions import IsTeacher, IsVerifiedTeacher
from apps.courses.serializers import CourseListSerializer
from apps.notifications.models import Notification

from .models import Order, Shop, Tariff
from .serializers import RESERVED_HANDLES, OrderSerializer, ShopSerializer, TariffSerializer

MAX_RECEIPT_BYTES = 5 * 1024 * 1024
IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp'}


def get_or_create_shop(user):
    shop = Shop.objects.filter(owner=user).first()
    if shop:
        return shop
    base = slugify(user.full_name)[:24].strip('-')
    if len(base) < 3 or base in RESERVED_HANDLES or re.fullmatch(r'\d+', base):
        base = 'ustoz'
    handle, n = base, 1
    while Shop.objects.filter(handle=handle).exists():
        n += 1
        handle = f'{base}-{n}'
    profile = getattr(user, 'teacher_profile', None)
    card = profile.bank_card if profile else ''
    return Shop.objects.create(
        owner=user, handle=handle,
        card_number=card if re.fullmatch(r'\d{16}', card) else '',
    )


def receipt_error(upload):
    if upload is None:
        return "To'lov chekini yuklang."
    if upload.size > MAX_RECEIPT_BYTES:
        return "Chek hajmi 5 MB dan oshmasligi kerak."
    ext = Path(upload.name).suffix.lower()
    if ext == '.pdf':
        ok = upload.read(5) == b'%PDF-'
    elif ext in IMAGE_EXTENSIONS:
        try:
            Image.open(upload).verify()
            ok = True
        except Exception:
            ok = False
    else:
        return "Chek JPG, PNG, WEBP yoki PDF bo'lishi kerak."
    upload.seek(0)
    return None if ok else "Fayl buzilgan yoki rasm emas."


def school_brand(shop, request):
    """Maktabning ommaviy ko'rinishi (karta va aloqa ma'lumotlarisiz)."""
    url = lambda f: request.build_absolute_uri(f.url) if f else None
    return {
        'handle': shop.handle,
        'name': shop.name or shop.owner.full_name,
        'logo': url(shop.logo),
        'cover': url(shop.cover),
        'color': shop.color,
    }


def is_full(course):
    limit = course.max_students or course.enrollment_limit
    return bool(limit) and Enrollment.objects.filter(course=course).count() >= limit


def sellable_course(slug):
    return get_object_or_404(Course, slug=slug, status=Course.Status.PUBLISHED, is_private=False)


class MyShopView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        data = ShopSerializer(get_or_create_shop(request.user), context={'request': request}).data
        data['is_verified'] = request.user.is_verified
        return success_response(data)

    def patch(self, request):
        serializer = ShopSerializer(get_or_create_shop(request.user), data=request.data,
                                    partial=True, context={'request': request})
        if not serializer.is_valid():
            first = next(iter(serializer.errors.values()))[0]
            return error_response(str(first), errors=serializer.errors)
        serializer.save()
        return success_response(serializer.data, "Saqlandi")


class PublicShopView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, handle):
        shop = get_object_or_404(Shop.objects.select_related('owner'), handle=handle, owner__is_active=True)
        owner = shop.owner
        courses = Course.objects.filter(teacher=owner, status=Course.Status.PUBLISHED, is_private=False)
        students = Enrollment.objects.filter(course__teacher=owner).values('student').distinct().count()
        return success_response({
            **school_brand(shop, request),
            'teacher': owner.full_name,
            'avatar': request.build_absolute_uri(owner.avatar.url) if owner.avatar else None,
            'headline': shop.headline,
            'about': shop.about,
            'telegram': shop.telegram,
            'is_verified': owner.is_verified,
            'students': students,
            'courses': CourseListSerializer(courses, many=True, context={'request': request}).data,
        })


class CheckoutView(APIView):
    """Karta raqami faqat tizimga kirgan xaridorga, aniq kurs uchun ko'rsatiladi."""
    permission_classes = [IsAuthenticated]

    def get(self, request, slug):
        course = sellable_course(slug)
        shop = Shop.objects.filter(owner=course.teacher).first()
        order = Order.objects.filter(course=course, student=request.user).first()
        tariffs = TariffSerializer(course.tariffs.all(), many=True).data
        data = {
            'tariffs': tariffs,
            'title': course.title,
            'teacher': course.teacher.full_name,
            'amount': course.effective_price,
            'is_enrolled': Enrollment.objects.filter(course=course, student=request.user).exists(),
            'order': OrderSerializer(order).data if order else None,
            'card_number': '',
            'card_holder': '',
        }
        if shop and (tariffs or course.effective_price > 0):
            data['card_number'] = shop.card_number
            data['card_holder'] = shop.card_holder
        return success_response(data)


class CreateOrderView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, slug):
        course = sellable_course(slug)
        if request.user.role != 'student':
            return error_response("Kurs sotib olish uchun o'quvchi hisobidan kiring.", status_code=403)
        if Enrollment.objects.filter(course=course, student=request.user).exists():
            return error_response("Bu kurs allaqachon sizda bor.")
        if is_full(course):
            return error_response("Kursda bo'sh o'rin qolmagan.")

        amount, tariff_name = course.effective_price, ''
        if course.tariffs.exists():
            chosen = str(request.data.get('tariff', ''))
            tariff = course.tariffs.filter(pk=chosen).first() if chosen.isdigit() else None
            if not tariff:
                return error_response("Tarifni tanlang.")
            amount, tariff_name = tariff.price, tariff.name

        if amount <= 0:
            Enrollment.objects.get_or_create(course=course, student=request.user)
            return success_response({'enrolled': True}, "Kurs ochildi", status_code=201)

        shop = Shop.objects.filter(owner=course.teacher).first()
        if not shop or not shop.card_number:
            return error_response("Ustoz hali to'lov kartasini kiritmagan.")

        upload = request.FILES.get('receipt')
        problem = receipt_error(upload)
        if problem:
            return error_response(problem)

        try:
            with transaction.atomic():
                order = Order.objects.create(
                    course=course, student=request.user,
                    amount=amount, tariff_name=tariff_name, receipt=upload,
                )
        except IntegrityError:
            return error_response("Chekingiz allaqachon tekshirilmoqda.")

        Notification.objects.create(
            recipient=course.teacher,
            type=Notification.Type.ENROLLMENT_REQUEST,
            title='Yangi chek',
            message=f'{request.user.full_name}: {course.title}'[:255],
            link='dashboard-teacher.html',
        )
        return success_response(OrderSerializer(order).data, "Chek yuborildi", status_code=201)


class MyOrdersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        orders = Order.objects.filter(student=request.user).select_related('course', 'student')
        return success_response(OrderSerializer(orders, many=True).data)


class IncomingOrdersView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        mine = Order.objects.filter(course__teacher=request.user)
        approved = mine.filter(status=Order.Status.APPROVED)
        month_start = timezone.localtime().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        totals = approved.aggregate(total=Sum('amount'), count=Count('id'))
        month = approved.filter(reviewed_at__gte=month_start).aggregate(total=Sum('amount'))
        return success_response({
            'stats': {
                'total': totals['total'] or 0,
                'month': month['total'] or 0,
                'sales': totals['count'],
                'pending': mine.filter(status=Order.Status.PENDING).count(),
            },
            'orders': OrderSerializer(mine.select_related('course', 'student')[:100], many=True).data,
        })


class ReviewOrderView(APIView):
    permission_classes = [IsVerifiedTeacher]
    approve = True

    def post(self, request, pk):
        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update(), pk=pk, course__teacher=request.user
            )
            if order.status != Order.Status.PENDING:
                return error_response("Bu chek allaqachon ko'rib chiqilgan.")
            if self.approve:
                order.status = Order.Status.APPROVED
                Enrollment.objects.get_or_create(course=order.course, student=order.student)
            else:
                order.status = Order.Status.REJECTED
                order.reject_reason = str(request.data.get('reason', '')).strip()[:200]
            order.reviewed_at = timezone.now()
            order.save()

        Notification.objects.create(
            recipient=order.student,
            type=(Notification.Type.ENROLLMENT_APPROVED if self.approve
                  else Notification.Type.ENROLLMENT_REJECTED),
            title='Kurs ochildi' if self.approve else 'Chek rad etildi',
            message=(order.course.title if self.approve
                     else f'{order.course.title}. {order.reject_reason}')[:255],
            link=f'course-detail.html?slug={order.course.slug}',
        )
        return success_response(OrderSerializer(order).data,
                                "Tasdiqlandi" if self.approve else "Rad etildi")


class ReceiptView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        order = get_object_or_404(Order.objects.select_related('course'), pk=pk)
        if request.user.id not in (order.student_id, order.course.teacher_id) and not request.user.is_staff:
            raise Http404
        try:
            handle = order.receipt.open('rb')
        except FileNotFoundError:
            raise Http404
        content_type = mimetypes.guess_type(order.receipt.name)[0] or 'application/octet-stream'
        response = FileResponse(handle, content_type=content_type)
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'private, no-store'
        return response


class CourseOfferView(APIView):
    """Kurs sahifasi uchun: tariflar va maktab ko'rinishi. Tariflarni kurs egasi almashtiradi."""
    def get_permissions(self):
        return [AllowAny()] if self.request.method == 'GET' else [IsVerifiedTeacher()]

    def get(self, request, slug):
        course = get_object_or_404(Course.objects.select_related('teacher'), slug=slug)
        if (course.status != Course.Status.PUBLISHED or course.is_private) and request.user != course.teacher:
            raise Http404
        shop = Shop.objects.filter(owner=course.teacher).select_related('owner').first()
        return success_response({
            'school': school_brand(shop, request) if shop else None,
            'tariffs': TariffSerializer(course.tariffs.all(), many=True).data,
        })

    def put(self, request, slug):
        course = get_object_or_404(Course, slug=slug, teacher=request.user)
        rows = request.data.get('tariffs')
        if not isinstance(rows, list) or len(rows) > 4:
            return error_response("Ko'pi bilan 4 ta tarif qo'shish mumkin.")
        serializer = TariffSerializer(data=rows, many=True)
        if not serializer.is_valid():
            return error_response("Har bir tarifda nom va kamida 1 000 so'm narx bo'lishi kerak.",
                                  errors=serializer.errors)
        with transaction.atomic():
            course.tariffs.all().delete()
            tariffs = Tariff.objects.bulk_create(
                [Tariff(course=course, **row) for row in serializer.validated_data])
            if tariffs:
                # Katalog eng arzon tarif narxini ko'rsatadi
                course.price, course.discount_price = min(t.price for t in tariffs), None
                course.save(update_fields=['price', 'discount_price', 'updated_at'])
        return success_response(TariffSerializer(course.tariffs.all(), many=True).data, "Tariflar saqlandi")


class StudentsView(APIView):
    """Ustozning o'quvchilari va ularning kursdagi jarayoni."""
    permission_classes = [IsTeacher]

    def get(self, request):
        rows = (Enrollment.objects.filter(course__teacher=request.user)
                .select_related('student', 'course').order_by('-pk')[:200])
        return success_response([{
            'name': e.student.full_name,
            'phone': e.student.phone,
            'course': e.course.title,
            'progress': round(float(e.progress_percent or 0)),
        } for e in rows])
