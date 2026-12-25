from django.contrib import admin

from .models import Order, Shop


@admin.register(Shop)
class ShopAdmin(admin.ModelAdmin):
    list_display = ('handle', 'owner', 'created_at')
    search_fields = ('handle',)


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ('id', 'course', 'student', 'amount', 'status', 'created_at')
    list_filter = ('status',)
    readonly_fields = ('receipt',)
