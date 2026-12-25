# Ustozxona: har bir ustozning o'z do'koni

## G'oya
Ustoz shaxsiy sahifa oladi (`/u/<manzil>/`) va havolasini Telegram kanaliga qo'yadi.
O'quvchi ustoz kartasiga pul o'tkazadi, chek yuklaydi. Ustoz pul tushganini tekshirib
tasdiqlaydi va kurs ochiladi. Platforma pulni ushlamaydi, to'lov tizimi shartnomasi kerak emas.

## Cheklovlar va ochiq savollar
- Chek haqiqiyligini tizim tekshirmaydi: ustoz kartasini o'zi ko'rishi shart.
- Platforma daromadi hali belgilanmagan (oylik obuna yoki sotuvdan foiz).
- Keyingi bosqich: Click/Payme orqali avtomatik to'lov, chek haqida Telegram xabari.

## Serverga qo'yish
- `python manage.py migrate` (yangi `shop` ilovasi).
- `PRIVATE_MEDIA_ROOT` doimiy diskda (volume) tursin, aks holda cheklar o'chib ketadi.

## 1-bosqich (2026-12-23): maktab va yangi interfeys

- Har bir ustozda maktab: nom, logotip, muqova, rang, havola `/u/<handle>/`.
- Kursga 4 tagacha tarif (`/api/v1/shop/courses/<slug>/offer/`); narx har doim serverdan olinadi.
- Ilova qobig'i: chap menyu, ustozning o'ng paneli, telefonda pastki menyu (`assets/css/shell.css`, `assets/js/u.js`).
- Logotip va muqova `MEDIA_ROOT`ga yoziladi: serverda u ham doimiy diskda bo'lishi kerak.
- Keyingisi: 2) kurs konstruktori va testlar, 3) Click/Payme, 4) promokod, statistika, xodimlar, Telegram kanal.

## 2-bosqich: kurs konstruktori (bajarildi)

- `builder.html`: kurs ma'lumoti, modullar, blokli darslar (sarlavha, matn, video, audio, rasm, fayl, tugma), nashr etish.
- Test turlari: bitta javob, bir nechta javob, qisqa javob, tartiblash. O'tish balli va urinishlar soni sozlanadi.
- `learn.html`: o'quvchining dars sahifasi. Javoblar serverda tekshiriladi, to'g'ri javoblar brauzerga yuborilmaydi.
- Keyin qo'shildi: moslashtirish, bo'shliq to'ldirish, ustoz tekshiradigan batafsil javob, darslarni ketma-ket ochish, matnda oddiy format.
- Vazifa, muhokama va taklif havolalari hozircha eski sahifalarda (`lesson.html`, `create-course.html`).
