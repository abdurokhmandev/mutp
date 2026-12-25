from django.db.models.signals import post_save
from django.dispatch import receiver
from apps.courses.models import Enrollment, QuizAttempt, HomeworkSubmission
from .models import Notification

@receiver(post_save, sender=Enrollment)
def notify_teacher_new_enrollment(sender, instance, created, **kwargs):
    if created and instance.course.teacher:
        Notification.objects.create(
            recipient=instance.course.teacher,
            type='new_enrollment',
            title='Yangi o\'quvchi',
            message=f'{instance.student.full_name} "{instance.course.title}" kursiga yozildi',
            link=f'dashboard-teacher.html#students-section'
        )

@receiver(post_save, sender=QuizAttempt)
def notify_teacher_quiz(sender, instance, created, **kwargs):
    if created and instance.lesson.module.course.teacher:
        Notification.objects.create(
            recipient=instance.lesson.module.course.teacher,
            type='quiz_completed',
            title='Javob tekshirishni kutmoqda' if instance.pending else 'Test yakunlandi',
            message=(f'{instance.student.full_name} "{instance.lesson.title}" bo\'yicha batafsil javob yubordi'
                     if instance.pending else
                     f'{instance.student.full_name} "{instance.lesson.title}" testini {instance.score:.0f}% bilan tugatdi'),
            link='dashboard-teacher.html#homework' if instance.pending else 'dashboard-teacher.html#students'
        )

@receiver(post_save, sender=HomeworkSubmission)
def notify_teacher_homework(sender, instance, created, **kwargs):
    if created and instance.status == 'submitted' and instance.homework.course.teacher:
        Notification.objects.create(
            recipient=instance.homework.course.teacher,
            type='homework_submitted',
            title='Yangi vazifa topshirildi',
            message=f'{instance.student.full_name} "{instance.homework.title}" vazifasini topshirdi',
            link=f'dashboard-teacher.html#homeworks-section'
        )


@receiver(post_save, sender=Notification)
def send_telegram_notification_trigger(sender, instance, created, **kwargs):
    if created and instance.recipient and instance.recipient.telegram_id:
        from .utils import send_telegram_notification
        import threading
        chat_id = instance.recipient.telegram_id
        tg_message = (
            f"🔔 <b>{instance.title or 'Yangi bildirishnoma'}</b>\n\n"
            f"{instance.message}\n\n"
            f"Batafsil ko'rish uchun saytga kiring."
        )
        threading.Thread(target=send_telegram_notification, args=(chat_id, tg_message)).start()
