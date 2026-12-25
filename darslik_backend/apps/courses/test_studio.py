from rest_framework.test import APITestCase

from apps.users.models import User

from .models import Course, Enrollment, LessonProgress, Module, Lesson


def make(name, role, **extra):
    return User.objects.create_user(username=name, email=f'{name}@example.test', password='x-Test-pass-1',
                                    first_name=name, role=role, **extra)


QUESTIONS = [
    {'kind': 'single', 'text': 'q1', 'options': [{'text': 'a', 'is_correct': True}, {'text': 'b'}]},
    {'kind': 'multiple', 'text': 'q2', 'options': [{'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': True}, {'text': 'c'}]},
    {'kind': 'short', 'text': 'q3', 'options': [{'text': "o'zbek"}]},
    {'kind': 'order', 'text': 'q4', 'options': [{'text': '1'}, {'text': '2'}, {'text': '3'}]},
]


class StudioTests(APITestCase):
    def setUp(self):
        self.teacher = make('ustoz', 'teacher', is_verified=True)
        self.other = make('boshqa', 'teacher', is_verified=True)
        self.student = make('talaba', 'student')
        course = Course.objects.create(teacher=self.teacher, title='Kurs', description='d')
        self.lesson = Lesson.objects.create(module=Module.objects.create(course=course, title='m', order=1),
                                            title='d', order=1)
        Enrollment.objects.create(student=self.student, course=course)

    def save(self, user=None, **extra):
        self.client.force_authenticate(user or self.teacher)
        return self.client.put(f'/api/v1/courses/studio/lessons/{self.lesson.pk}/',
                               {'title': 'Dars', 'questions': QUESTIONS, **extra}, format='json')

    def test_only_owner_edits_and_bad_links_are_refused(self):
        self.assertEqual(self.save(self.other).status_code, 404)
        bad = [{'type': 'button', 'text': 'x', 'url': 'javascript:alert(1)'}]
        self.assertEqual(self.save(blocks=bad).status_code, 400)

    def test_answers_are_hidden_and_graded_on_the_server(self):
        self.assertEqual(self.save(max_attempts=2).status_code, 200)
        self.client.force_authenticate(self.student)
        for url in (f'/api/v1/courses/learn/lessons/{self.lesson.pk}/', f'/api/v1/courses/lessons/{self.lesson.pk}/'):
            body = self.client.get(url).content.decode()
            self.assertNotIn('is_correct', body)
            self.assertNotIn('zbek', body)
        single, multiple, short, order = self.lesson.questions.all()
        ids = lambda q, texts: [q.options.get(text=t).pk for t in texts]
        answers = {single.pk: ids(single, 'a')[0], multiple.pk: ids(multiple, 'ab'),
                   short.pk: ' O‘ZBEK ', order.pk: ids(order, '123')}
        submit = f'/api/v1/courses/lessons/{self.lesson.pk}/quiz/submit/'
        wrong = self.client.post(submit, {'answers': {order.pk: ids(order, '321')}}, format='json')
        self.assertEqual(wrong.data['data']['score'], 0)
        right = self.client.post(submit, {'answers': answers}, format='json')
        self.assertEqual(right.data['data']['score'], 100)
        self.assertTrue(LessonProgress.objects.get().is_completed)
        self.assertEqual(self.client.post(submit, {'answers': answers}, format='json').status_code, 400)

    def test_match_and_blank_are_graded_without_leaking_answers(self):
        rows = [{'kind': 'match', 'text': 'm', 'options': [{'text': 'cat', 'pair': 'mushuk'}, {'text': 'dog', 'pair': 'it'}]},
                {'kind': 'blank', 'text': 'I ___ a ___.', 'options': [{'text': 'am|was'}, {'text': 'teacher'}]}]
        self.assertEqual(self.save(questions=rows).status_code, 200)
        self.client.force_authenticate(self.student)
        data = self.client.get(f'/api/v1/courses/learn/lessons/{self.lesson.pk}/').data['data']
        match, blank = data['questions']
        self.assertEqual(match['pairs'], ['it', 'mushuk'])
        self.assertEqual(blank['options'], [])
        q = self.lesson.questions.get(kind='match')
        answers = {match['id']: {str(o.pk): o.pair for o in q.options.all()}, blank['id']: ['was', 'Teacher']}
        result = self.client.post(f'/api/v1/courses/lessons/{self.lesson.pk}/quiz/submit/', {'answers': answers}, format='json')
        self.assertEqual(result.data['data']['score'], 100)

    def test_long_answer_waits_for_the_teacher(self):
        self.assertEqual(self.save(questions=[{'kind': 'long', 'text': 'Yozing', 'options': []}]).status_code, 200)
        question = self.lesson.questions.get()
        url = f'/api/v1/courses/lessons/{self.lesson.pk}/quiz/submit/'
        self.client.force_authenticate(self.student)
        body = {'answers': {question.pk: 'Mening javobim'}}
        self.assertTrue(self.client.post(url, body, format='json').data['data']['pending'])
        self.assertEqual(self.client.post(url, body, format='json').status_code, 400)
        self.client.patch(f'/api/v1/courses/lessons/{self.lesson.pk}/progress/', {'is_completed': True}, format='json')
        self.assertFalse(LessonProgress.objects.filter(is_completed=True).exists())

        self.client.force_authenticate(self.other)
        attempt = self.lesson.quiz_attempts.get()
        review = f'/api/v1/courses/studio/reviews/{attempt.pk}/'
        self.assertEqual(self.client.post(review, {'marks': {question.pk: True}}, format='json').status_code, 404)
        self.client.force_authenticate(self.teacher)
        done = self.client.post(review, {'marks': {str(question.pk): True}, 'comment': 'Zo\'r'}, format='json')
        self.assertEqual(done.data['data']['score'], 100)
        self.assertTrue(LessonProgress.objects.get().is_completed)

    def test_sequential_course_opens_lessons_one_by_one(self):
        course = self.lesson.module.course
        course.sequential = True
        course.save()
        second = Lesson.objects.create(module=self.lesson.module, title='d2', order=2)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f'/api/v1/courses/learn/lessons/{second.pk}/').status_code, 403)
        self.assertEqual(self.client.patch(f'/api/v1/courses/lessons/{second.pk}/progress/', {'is_completed': True}, format='json').status_code, 403)
        self.client.patch(f'/api/v1/courses/lessons/{self.lesson.pk}/progress/', {'is_completed': True}, format='json')
        self.assertEqual(self.client.get(f'/api/v1/courses/learn/lessons/{second.pk}/').status_code, 200)
