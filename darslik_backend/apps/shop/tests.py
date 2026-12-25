import shutil
import tempfile
from io import BytesIO

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from apps.courses.models import Course, Enrollment
from apps.users.models import User

from .models import Order, Shop


def make_user(name, role, **extra):
    return User.objects.create_user(
        username=name, email=f'{name}@example.test', password='x-Test-pass-1',
        first_name=name.title(), last_name='Test', role=role, **extra,
    )


def png():
    buffer = BytesIO()
    Image.new('RGB', (4, 4)).save(buffer, 'PNG')
    return SimpleUploadedFile('chek.png', buffer.getvalue(), content_type='image/png')


PRIVATE = tempfile.mkdtemp()


@override_settings(PRIVATE_MEDIA_ROOT=PRIVATE)
class SaleFlowTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(PRIVATE, ignore_errors=True)

    def setUp(self):
        self.teacher = make_user('ustoz', 'teacher', is_verified=True)
        self.other = make_user('boshqa', 'teacher', is_verified=True)
        self.student = make_user('talaba', 'student')
        Shop.objects.create(owner=self.teacher, handle='ustoz-test', card_number='8600000000000000')
        self.course = Course.objects.create(
            teacher=self.teacher, title='Algebra', description='d', price=100000,
            status=Course.Status.PUBLISHED,
        )

    def order(self, upload=None):
        self.client.force_authenticate(self.student)
        return self.client.post(f'/api/v1/shop/courses/{self.course.slug}/order/',
                                {'receipt': upload or png()}, format='multipart')

    def test_approval_opens_the_course(self):
        self.assertEqual(self.order().status_code, 201)
        self.assertFalse(Enrollment.objects.exists())
        self.client.force_authenticate(self.teacher)
        order = Order.objects.get()
        self.assertEqual(self.client.post(f'/api/v1/shop/orders/{order.pk}/approve/').status_code, 200)
        self.assertTrue(Enrollment.objects.filter(student=self.student, course=self.course).exists())
        self.assertEqual(self.client.post(f'/api/v1/shop/orders/{order.pk}/reject/').status_code, 400)

    def test_second_pending_receipt_is_refused(self):
        self.order()
        self.assertEqual(self.order().status_code, 400)
        self.assertEqual(Order.objects.count(), 1)

    def test_fake_image_is_refused(self):
        response = self.order(SimpleUploadedFile('chek.png', b'<script>', content_type='image/png'))
        self.assertEqual(response.status_code, 400)

    def test_other_teacher_cannot_see_or_approve(self):
        self.order()
        pk = Order.objects.get().pk
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(f'/api/v1/shop/orders/{pk}/receipt/').status_code, 404)
        self.assertEqual(self.client.post(f'/api/v1/shop/orders/{pk}/approve/').status_code, 404)

    def test_public_pages_do_not_leak_card_or_contacts(self):
        for url in ('/api/v1/shop/public/ustoz-test/', '/api/v1/auth/teachers/',
                    f'/api/v1/auth/teachers/{self.teacher.pk}/'):
            body = self.client.get(url).content.decode()
            self.assertNotIn('8600000000000000', body, url)
            self.assertNotIn('ustoz@example.test', body, url)

    def test_tariff_price_is_taken_from_the_server(self):
        url = f'/api/v1/shop/courses/{self.course.slug}/offer/'
        rows = {'tariffs': [{'name': 'Bazaviy', 'price': 150000}, {'name': 'VIP', 'price': 250000}]}
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.put(url, rows, format='json').status_code, 404)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.put(url, rows, format='json').status_code, 200)
        self.course.refresh_from_db()
        self.assertEqual(self.course.price, 150000)
        self.assertEqual(self.order().status_code, 400)  # tarif tanlanmagan
        vip = self.course.tariffs.get(name='VIP')
        response = self.client.post(f'/api/v1/shop/courses/{self.course.slug}/order/',
                                    {'receipt': png(), 'tariff': vip.pk, 'amount': 1}, format='multipart')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Order.objects.get().amount, 250000)
