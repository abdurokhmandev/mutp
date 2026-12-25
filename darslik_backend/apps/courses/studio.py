"""Kurs konstruktori (ustoz) va dars sahifasi (o'quvchi)."""
import random
import re
import uuid
from pathlib import Path

from django.core.files.storage import default_storage
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.core.utils import error_response, success_response
from apps.notifications.models import Notification

from .grading import public_options, public_pairs
from .models import AnswerOption, Enrollment, Lesson, LessonProgress, Module, Question, QuizAttempt
from .permissions import IsEnrolledOrFreePreview, IsVerifiedTeacher, locked_ids

# HTML va SVG ataylab yo'q: ular sayt nomidan skript ishga tushirishi mumkin
UPLOAD_TYPES = {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp3', '.m4a', '.ogg', '.wav', '.pdf',
                '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.zip', '.txt'}
MAX_UPLOAD = 20 * 1024 * 1024


class BlockError(ValueError):
    pass


def _url(value):
    value = str(value or '').strip()
    if not value.startswith(('https://', 'http://', '/media/')):
        raise BlockError("Havola https:// bilan boshlanishi kerak.")
    return value[:500]


def clean_blocks(blocks):
    if not isinstance(blocks, list) or len(blocks) > 60:
        raise BlockError("Bloklar ro'yxati noto'g'ri (ko'pi bilan 60 ta).")
    cleaned = []
    for block in blocks:
        kind = block.get('type') if isinstance(block, dict) else None
        text = str(block.get('text', '')).strip() if kind else ''
        if kind in ('heading', 'text'):
            if text:
                cleaned.append({'type': kind, 'text': text[:10000]})
        elif kind in ('video', 'audio', 'image'):
            cleaned.append({'type': kind, 'url': _url(block.get('url'))})
        elif kind in ('file', 'button'):
            cleaned.append({'type': kind, 'url': _url(block.get('url')), 'text': text[:100] or 'Ochish'})
        else:
            raise BlockError("Noma'lum blok turi.")
    return cleaned


def clean_questions(rows):
    if not isinstance(rows, list) or len(rows) > 50:
        raise BlockError("Savollar ko'pi bilan 50 ta.")
    cleaned = []
    for n, row in enumerate(rows, 1):
        kind = row.get('kind', 'single')
        text = str(row.get('text', '')).strip()
        options = [(str(o.get('text', '')).strip()[:300], bool(o.get('is_correct')), str(o.get('pair', '')).strip()[:300])
                   for o in row.get('options', []) if str(o.get('text', '')).strip()]
        right = sum(ok for _, ok, _ in options)
        if kind not in Question.Kind.values or not text:
            raise BlockError(f"{n}-savol matni yoki turi noto'g'ri.")
        if kind == 'short' and not options:
            raise BlockError(f"{n}-savolga to'g'ri javobni yozing.")
        if kind == 'order' and len(options) < 2:
            raise BlockError(f"{n}-savolga kamida 2 ta element kiriting.")
        if kind in ('single', 'multiple') and (len(options) < 2 or not right):
            raise BlockError(f"{n}-savolga kamida 2 ta variant kiriting va to'g'risini belgilang.")
        if kind == 'single' and right != 1:
            raise BlockError(f"{n}-savolda faqat bitta to'g'ri javob bo'lishi kerak.")
        if kind == 'match' and (len(options) < 2 or not all(pair for *_, pair in options)):
            raise BlockError(f"{n}-savolga kamida 2 ta to'liq juft kiriting.")
        if kind == 'blank' and (not options or len(re.findall(r'_{3,}', text)) != len(options)):
            raise BlockError(f"{n}-savolda har bir ___ uchun bittadan javob yozing.")
        if kind == 'long':
            options = []
        cleaned.append((kind, text, options))
    return cleaned


def own_lesson(request, pk):
    return get_object_or_404(Lesson, pk=pk, module__course__teacher=request.user)


class StudioLessonView(APIView):
    permission_classes = [IsVerifiedTeacher]

    def get(self, request, pk):
        lesson = own_lesson(request, pk)
        return success_response({
            'id': lesson.id, 'title': lesson.title, 'is_free_preview': lesson.is_free_preview,
            'blocks': lesson.blocks, 'video_url': lesson.video_url, 'text_content': lesson.text_content,
            'pass_percent': lesson.pass_percent, 'max_attempts': lesson.max_attempts,
            'questions': [{
                'kind': q.kind, 'text': q.text,
                'options': [{'text': o.text, 'is_correct': o.is_correct, 'pair': o.pair}
                            for o in sorted(q.options.all(), key=lambda o: (o.position, o.id))],
            } for q in lesson.questions.prefetch_related('options')],
        })

    def put(self, request, pk):
        lesson = own_lesson(request, pk)
        data = request.data
        try:
            title = str(data.get('title', '')).strip()[:200]
            if not title:
                raise BlockError("Dars nomini yozing.")
            blocks = clean_blocks(data.get('blocks', []))
            questions = clean_questions(data.get('questions', []))
            pass_percent = min(100, max(1, int(data.get('pass_percent') or 70)))
            max_attempts = min(20, max(0, int(data.get('max_attempts') or 0)))
        except (BlockError, TypeError, ValueError, AttributeError) as e:
            return error_response(str(e) if isinstance(e, BlockError) else "Ma'lumot noto'g'ri.")

        with transaction.atomic():
            lesson.title, lesson.blocks = title, blocks
            lesson.pass_percent, lesson.max_attempts = pass_percent, max_attempts
            lesson.is_free_preview = bool(data.get('is_free_preview'))
            lesson.save(update_fields=['title', 'blocks', 'pass_percent', 'max_attempts', 'is_free_preview'])
            lesson.questions.all().delete()
            for order, (kind, text, options) in enumerate(questions, 1):
                question = Question.objects.create(lesson=lesson, kind=kind, text=text, order=order)
                rows = [AnswerOption(question=question, text=t, position=i, pair=pair if kind == 'match' else '',
                                     is_correct=ok or kind not in ('single', 'multiple'))
                        for i, (t, ok, pair) in enumerate(options)]
                if kind in ('order', 'match'):
                    # id ketma-ketligi to'g'ri tartibni oshkor qilmasin
                    random.shuffle(rows)
                AnswerOption.objects.bulk_create(rows)
        return success_response({'id': lesson.id}, "Dars saqlandi")


class StudioModuleView(APIView):
    permission_classes = [IsVerifiedTeacher]

    def _module(self, request, pk):
        return get_object_or_404(Module, pk=pk, course__teacher=request.user)

    def patch(self, request, pk):
        module = self._module(request, pk)
        title = str(request.data.get('title', '')).strip()[:200]
        if not title:
            return error_response("Modul nomini yozing.")
        module.title = title
        module.save(update_fields=['title'])
        return success_response({'id': module.id}, "Saqlandi")

    def delete(self, request, pk):
        self._module(request, pk).delete()
        return success_response(message="Modul o'chirildi")


class StudioUploadView(APIView):
    permission_classes = [IsVerifiedTeacher]

    def post(self, request):
        upload = request.FILES.get('file')
        if not upload:
            return error_response("Fayl tanlanmagan.")
        ext = Path(upload.name).suffix.lower()
        if ext not in UPLOAD_TYPES:
            return error_response("Bu turdagi faylni yuklab bo'lmaydi.")
        if upload.size > MAX_UPLOAD:
            return error_response("Fayl 20 MB dan oshmasligi kerak.")
        name = default_storage.save(f'blocks/{uuid.uuid4().hex}{ext}', upload)
        return success_response({'url': default_storage.url(name), 'name': upload.name[:100]})


class LearnLessonView(APIView):
    """O'quvchi uchun dars: bloklar, savollar (javobsiz) va urinishlar."""
    permission_classes = [IsAuthenticated, IsEnrolledOrFreePreview]

    def get(self, request, pk):
        lesson = get_object_or_404(Lesson.objects.select_related('module__course'), pk=pk)
        self.check_object_permissions(request, lesson)
        course = lesson.module.course
        enrollment = Enrollment.objects.filter(student=request.user, course=course).first()
        done = set(LessonProgress.objects.filter(enrollment=enrollment, is_completed=True)
                   .values_list('lesson_id', flat=True)) if enrollment else set()
        attempts = list(QuizAttempt.objects.filter(student=request.user, lesson=lesson).order_by('completed_at', 'id'))
        scores = [a.score for a in attempts if not a.pending]
        comment = next((a.review.get('comment') for a in reversed(attempts) if a.review.get('comment')), '')
        locked = locked_ids(enrollment) if enrollment else set()
        return success_response({
            'id': lesson.id, 'title': lesson.title,
            'course': {'title': course.title, 'slug': course.slug},
            'video_url': lesson.video_url,
            'video_file': request.build_absolute_uri(lesson.video_file.url) if lesson.video_file else '',
            'text_content': lesson.text_content or lesson.content,
            'blocks': lesson.blocks,
            'questions': [{'id': q.id, 'kind': q.kind, 'text': q.text, 'options': public_options(q),
                           'pairs': public_pairs(q)}
                          for q in lesson.questions.prefetch_related('options')],
            'pass_percent': lesson.pass_percent, 'max_attempts': lesson.max_attempts,
            'attempts_used': len(attempts), 'best_score': round(max(scores)) if scores else None,
            'pending': any(a.pending for a in attempts), 'comment': comment,
            'is_enrolled': bool(enrollment), 'is_completed': lesson.id in done,
            'modules': [{'title': m.title, 'lessons': [
                {'id': item.id, 'title': item.title, 'done': item.id in done,
                 'locked': item.id in locked and not item.is_free_preview}
                for item in m.lessons.all()]}
                for m in course.modules.prefetch_related('lessons')],
        })


def pending_attempts(user):
    return (QuizAttempt.objects.filter(pending=True, lesson__module__course__teacher=user)
            .select_related('student', 'lesson__module__course').order_by('completed_at'))


class StudioReviewsView(APIView):
    """Ustoz tekshiradigan batafsil javoblar."""
    permission_classes = [IsVerifiedTeacher]

    def get(self, request):
        return success_response([{
            'id': a.id, 'student': a.student.full_name, 'lesson': a.lesson.title,
            'course': a.lesson.module.course.title, 'answers': a.review.get('answers', []),
        } for a in pending_attempts(request.user)])


class StudioReviewView(APIView):
    permission_classes = [IsVerifiedTeacher]

    def post(self, request, pk):
        marks = request.data.get('marks')
        with transaction.atomic():
            attempt = get_object_or_404(pending_attempts(request.user).select_for_update(), pk=pk)
            rows = attempt.review.get('answers', [])
            if not isinstance(marks, dict) or any(str(r['id']) not in marks for r in rows):
                return error_response("Har bir javobni baholang.")
            correct = attempt.review['correct'] + sum(marks[str(r['id'])] is True for r in rows)
            attempt.score = correct / attempt.review['total'] * 100
            attempt.pending = False
            attempt.review['comment'] = str(request.data.get('comment', '')).strip()[:1000]
            attempt.save(update_fields=['score', 'pending', 'review'])

            lesson = attempt.lesson
            enrollment = Enrollment.objects.filter(student=attempt.student, course=lesson.module.course).first()
            passed = attempt.score >= lesson.pass_percent
            if passed and enrollment:
                progress, _ = LessonProgress.objects.get_or_create(enrollment=enrollment, lesson=lesson)
                if not progress.is_completed:
                    progress.is_completed = True
                    progress.save()
                    attempt.student.add_xp(20 + int(attempt.score))

        Notification.objects.create(
            recipient=attempt.student, type='quiz_completed', title='Javobingiz tekshirildi',
            message=f'"{lesson.title}": {attempt.score:.0f}%', link=f'learn.html?id={lesson.id}')
        return success_response({'score': round(attempt.score)}, "Baholandi")
