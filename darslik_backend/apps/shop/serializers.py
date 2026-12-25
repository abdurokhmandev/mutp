import re

from rest_framework import serializers

from .models import Order, Shop, Tariff

RESERVED_HANDLES = {'admin', 'api', 'auth', 'u', 'static', 'media', 'assets', 'courses', 'invite'}


class ShopSerializer(serializers.ModelSerializer):
    """Ustozning o'ziga ko'rinadigan sozlamalar (karta bilan)."""
    handle = serializers.CharField(max_length=30)

    class Meta:
        model = Shop
        fields = ['handle', 'name', 'logo', 'cover', 'color', 'headline', 'about', 'telegram', 'card_number', 'card_holder']

    def validate_handle(self, value):
        value = value.strip().lower()
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]{2,29}', value) or value in RESERVED_HANDLES:
            raise serializers.ValidationError("Manzil 3–30 belgi: lotin harflari, raqam va chiziqcha.")
        taken = Shop.objects.filter(handle=value)
        if self.instance:
            taken = taken.exclude(pk=self.instance.pk)
        if taken.exists():
            raise serializers.ValidationError("Bu manzil band. Boshqasini tanlang.")
        return value

    def validate_color(self, value):
        if not re.fullmatch(r'#[0-9a-fA-F]{6}', value):
            raise serializers.ValidationError("Rang #rrggbb ko'rinishida bo'lishi kerak.")
        return value.lower()

    def _validate_image(self, upload):
        if upload and upload.size > 3 * 1024 * 1024:
            raise serializers.ValidationError("Rasm hajmi 3 MB dan oshmasligi kerak.")
        return upload

    validate_logo = validate_cover = _validate_image

    def validate_card_number(self, value):
        digits = re.sub(r'\s', '', value)
        if digits and not re.fullmatch(r'\d{16}', digits):
            raise serializers.ValidationError("Karta raqami 16 ta raqamdan iborat bo'lishi kerak.")
        return digits

    def validate_telegram(self, value):
        value = value.strip().lstrip('@')
        if value and not re.fullmatch(r'[A-Za-z0-9_]{4,32}', value):
            raise serializers.ValidationError("Telegram username noto'g'ri.")
        return value


class OrderSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source='course.title', read_only=True)
    course_slug = serializers.CharField(source='course.slug', read_only=True)
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    student_phone = serializers.CharField(source='student.phone', read_only=True)

    class Meta:
        model = Order
        fields = ['id', 'course_title', 'course_slug', 'student_name', 'student_phone',
                  'tariff_name', 'amount', 'status', 'reject_reason', 'created_at', 'reviewed_at']


class TariffSerializer(serializers.ModelSerializer):
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=1000)

    class Meta:
        model = Tariff
        fields = ['id', 'name', 'price', 'old_price', 'description']
