import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models


def receipt_storage():
    """Cheklar MEDIA_ROOT'dan tashqarida: ularni faqat API orqali ko'rish mumkin."""
    return FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT)


def receipt_path(instance, filename):
    return f"receipts/{uuid.uuid4().hex}{Path(filename).suffix.lower()}"


def school_image_path(instance, filename):
    return f"schools/{uuid.uuid4().hex}{Path(filename).suffix.lower()}"


class Shop(models.Model):
    """Ustozning onlayn maktabi: /u/<handle>/"""
    owner       = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='shop')
    handle      = models.SlugField(max_length=30, unique=True)
    name        = models.CharField(max_length=60, blank=True)
    logo        = models.ImageField(upload_to=school_image_path, blank=True)
    cover       = models.ImageField(upload_to=school_image_path, blank=True)
    color       = models.CharField(max_length=7, default='#2f5bea')
    headline    = models.CharField(max_length=120, blank=True)
    about       = models.TextField(blank=True, max_length=2000)
    telegram    = models.CharField(max_length=40, blank=True)
    card_number = models.CharField(max_length=19, blank=True)
    card_holder = models.CharField(max_length=60, blank=True)
    created_at  = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Maktab"
        verbose_name_plural = "Maktablar"

    def __str__(self):
        return self.handle


class Tariff(models.Model):
    """Kursning sotuv varianti: Bazaviy, Kengaytirilgan va h.k."""
    course      = models.ForeignKey('courses.Course', on_delete=models.CASCADE, related_name='tariffs')
    name        = models.CharField(max_length=40)
    price       = models.DecimalField(max_digits=10, decimal_places=2)
    old_price   = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    description = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ['price', 'id']
        verbose_name = 'Tarif'
        verbose_name_plural = 'Tariflar'

    def __str__(self):
        return f'{self.course} — {self.name}'


class Order(models.Model):
    """O'quvchi ustoz kartasiga pul o'tkazib, chek yuboradi; ustoz tasdiqlaydi."""
    class Status(models.TextChoices):
        PENDING  = 'pending',  'Tekshirilmoqda'
        APPROVED = 'approved', 'Tasdiqlandi'
        REJECTED = 'rejected', 'Rad etildi'

    course        = models.ForeignKey('courses.Course', on_delete=models.PROTECT, related_name='orders')
    student       = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='orders')
    amount        = models.DecimalField(max_digits=10, decimal_places=2)
    tariff_name   = models.CharField(max_length=40, blank=True)  # tarif keyin o'zgarsa ham saqlanadi
    receipt       = models.FileField(upload_to=receipt_path, storage=receipt_storage)
    status        = models.CharField(max_length=10, choices=Status, default=Status.PENDING)
    reject_reason = models.CharField(max_length=200, blank=True)
    created_at    = models.DateTimeField(auto_now_add=True)
    reviewed_at   = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Buyurtma"
        verbose_name_plural = "Buyurtmalar"
        constraints = [
            models.UniqueConstraint(
                fields=['course', 'student'],
                condition=models.Q(status='pending'),
                name='one_pending_order_per_course',
            )
        ]

    def __str__(self):
        return f"#{self.pk} {self.course} ({self.status})"
