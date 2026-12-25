from django.urls import path

from . import views

urlpatterns = [
    path('me/', views.MyShopView.as_view()),
    path('students/', views.StudentsView.as_view()),
    path('courses/<slug:slug>/offer/', views.CourseOfferView.as_view()),
    path('orders/mine/', views.MyOrdersView.as_view()),
    path('orders/incoming/', views.IncomingOrdersView.as_view()),
    path('orders/<int:pk>/approve/', views.ReviewOrderView.as_view(approve=True)),
    path('orders/<int:pk>/reject/', views.ReviewOrderView.as_view(approve=False)),
    path('orders/<int:pk>/receipt/', views.ReceiptView.as_view()),
    path('courses/<slug:slug>/checkout/', views.CheckoutView.as_view()),
    path('courses/<slug:slug>/order/', views.CreateOrderView.as_view()),
    path('public/<slug:handle>/', views.PublicShopView.as_view()),
]
