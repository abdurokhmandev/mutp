// Ustozxona: umumiy sahifa qobig'i va yordamchilar
const U = {
  $: (id) => document.getElementById(id),

  esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  money(value) {
    const n = Math.round(Number(value) || 0);
    return n ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm" : 'Bepul';
  },

  date(iso) {
    const d = new Date(iso);
    const two = (n) => String(n).padStart(2, '0');
    return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
  },

  param: (name) => new URLSearchParams(location.search).get(name),

  // Faqat shu saytning o'ziga qaytaramiz (ochiq redirect bo'lmasin)
  safeNext(path) {
    if (!path) return null;
    try {
      const url = new URL(path, location.origin);
      return url.origin === location.origin ? url.pathname + url.search + url.hash : null;
    } catch { return null; }
  },

  user() {
    if (!API.getAccessToken()) return null;
    try { return JSON.parse(localStorage.getItem('user_data')); } catch { return null; }
  },

  remember(user) {
    localStorage.setItem('user_data', JSON.stringify(user));
    localStorage.setItem('user_role', user.role);
  },

  requireAuth(role) {
    const user = this.user();
    const here = encodeURIComponent(location.pathname + location.search);
    if (!user) { location.replace(`/auth.html?next=${here}`); return null; }
    if (role && user.role !== role) { location.replace(this.home(user)); return null; }
    return user;
  },

  home: (user) => (user.role === 'teacher' ? '/dashboard-teacher.html' : '/dashboard-student.html'),

  toast(message, bad) {
    let el = this.$('toast');
    if (!el) {
      el = document.body.appendChild(document.createElement('div'));
      el.id = 'toast';
      el.setAttribute('role', 'status');
    }
    el.textContent = message;
    el.className = bad ? 'bad' : '';
    el.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
  },

  // Formani yuboradi: tugmani bloklaydi, xatoni ko'rsatadi
  onSubmit(form, handler) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = event.submitter || form.querySelector('button');
      button.disabled = true;
      try { await handler(new FormData(form), form); }
      catch (error) { this.toast(error.message, true); }
      finally { button.disabled = false; }
    });
  },

  cover(course) {
    return course.thumbnail
      ? `<img src="${this.esc(course.thumbnail)}" alt="">`
      : this.esc((course.title || '?').trim().charAt(0).toUpperCase());
  },

  priceTag(course) {
    const old = Number(course.effective_price) < Number(course.price)
      ? `<s>${this.money(course.price)}</s>` : '';
    return `<div class="price">${old}${this.money(course.effective_price)}</div>`;
  },

  courseCard(course) {
    return `<a class="course" href="/course-detail.html?slug=${encodeURIComponent(course.slug)}">
      <div class="cover">${this.cover(course)}</div>
      <div class="body">
        <span class="mute">${Number(course.student_count) || 0} o'quvchi · ${Number(course.lessons_count) || 0} dars</span>
        <h3>${this.esc(course.title)}</h3>
        <span class="mute">${this.esc(course.teacher_name)}</span>
        ${Number(course.effective_price) ? this.priceTag(course) : '<div class="price"><span class="badge">Bepul</span></div>'}
      </div></a>`;
  },

  async logout() {
    const refresh = API.getRefreshToken();
    if (refresh) await API.post('/auth/logout/', { refresh }).catch(() => {});
    API.clearTokens();
    location.href = '/';
  },

  async notifications() {
    let items = [];
    try {
      const { data } = await API.get('/notifications/');
      items = data.results;
      if (data.unread_count) this.badge('[data-bell]', data.unread_count);
    } catch { return; }
    document.querySelectorAll('[data-bell]').forEach((bell) => bell.addEventListener('click', () => {
      const box = document.body.appendChild(document.createElement('dialog'));
      box.innerHTML = `<h3 style="margin-bottom:12px">Xabarlar</h3><ul style="list-style:none">${items.map((n) =>
        `<li style="padding:8px 0;border-bottom:1px solid #e5e7ed"><b>${this.esc(n.title)}</b><br>${this.esc(n.message)}</li>`).join('') || '<li>Hozircha xabar yo\'q.</li>'}</ul>
        <form method="dialog" style="margin-top:14px"><button class="btn alt block">Yopish</button></form>`;
      box.addEventListener('close', () => box.remove());
      box.showModal();
      bell.querySelector('.x-badge')?.remove();
      API.post('/notifications/read-all/', {}).catch(() => {});
    }));
  },

  badge(selector, count) {
    document.querySelectorAll(selector).forEach((el) => {
      el.querySelector('.x-badge')?.remove();
      el.insertAdjacentHTML('beforeend', `<span class="x-badge">${Number(count)}</span>`);
    });
  },

  // Maktab rangi, logotipi va nomi butun sahifaga qo'llanadi
  brand(school) {
    if (!school) return;
    const hex = /^#[0-9a-f]{6}$/i.test(school.color) ? school.color : '#2f5bea';
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const root = document.documentElement.style;
    root.setProperty('--accent', hex);
    root.setProperty('--on-accent', r * 0.299 + g * 0.587 + b * 0.114 > 160 ? '#14161c' : '#ffffff');
    document.querySelectorAll('.x-brand, .logo').forEach((el) => {
      el.href = `/u/${encodeURIComponent(school.handle)}/`;
      el.innerHTML = this.logoMark(school) + `<span>${this.esc(school.name)}</span>`;
    });
  },

  logoMark(school) {
    return school?.logo
      ? `<img class="x-logo" src="${this.esc(school.logo)}" alt="">`
      : `<span class="x-logo">${this.esc((school?.name || 'U').charAt(0).toUpperCase())}</span>`;
  },

  icons: {
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
    learn: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5"/>',
    catalog: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    task: '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c1-5 13-5 14 0M16 5a3.5 3.5 0 010 7M18 15c3 1 4 3 4 5"/>',
    cash: '<path d="M3 6h18v12H3zM3 10h18M7 15h4"/>',
    box: '<path d="M12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9"/>',
    school: '<path d="M4 21V9l8-6 8 6v12zM9 21v-6h6v6"/>',
    bell: '<path d="M6 17V10a6 6 0 0112 0v7l2 2H4zM10 21h4"/>',
    out: '<path d="M9 4H4v16h5M15 8l5 4-5 4M20 12H9"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  },

  svg(name) { return `<svg viewBox="0 0 24 24" aria-hidden="true">${this.icons[name]}</svg>`; },

  isCurrent(href) {
    const url = new URL(href, location.origin);
    const path = location.pathname.replace(/create-course|builder/, 'dashboard-teacher');
    if (url.pathname !== path) return false;
    if (!url.pathname.includes('dashboard-teacher')) return true;
    const section = /create-course|builder/.test(location.pathname) ? '#courses' : (location.hash || '#home');
    return (url.hash || '#home') === section;
  },

  mark() {
    document.querySelectorAll('.x-side a, .x-rail a, .x-bar a').forEach((a) => {
      if (this.isCurrent(a.getAttribute('href'))) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  },

  appShell(user) {
    const teacher = user.role === 'teacher';
    const link = (href, icon, text) => `<a class="x-link" href="${href}">${this.svg(icon)}<span>${text}</span></a>`;
    const manage = [
      ['/dashboard-teacher.html#courses', 'box', 'Mahsulotlar'],
      ['/dashboard-teacher.html#sales', 'cash', 'Sotuv'],
      ['/dashboard-teacher.html#homework', 'task', 'Amaliyot'],
      ['/dashboard-teacher.html#students', 'users', "O'quvchilar"],
      ['/dashboard-teacher.html#school', 'school', 'Maktabim'],
    ];
    const main = teacher
      ? [['/dashboard-teacher.html', 'home', 'Bosh sahifa'], ['/chat.html', 'chat', 'Messenjer'], ['/courses.html', 'catalog', 'Katalog']]
      : [['/dashboard-student.html', 'learn', "Ta'lim"], ['/courses.html', 'catalog', 'Katalog'], ['/chat.html', 'chat', 'Messenjer'], ['/homework.html', 'task', 'Vazifalar']];
    const side = main.map((i) => link(...i)).join('')
      + link('/profile.html', 'user', 'Profil')
      // telefonda o'ng panel yashiringani uchun boshqaruv bo'limlari shu yerda ham turadi
      + (teacher ? `<div class="x-manage">${manage.map((i) => link(...i)).join('')}</div>` : '')
      + `<div style="margin-top:auto"></div>
         <button class="x-link" data-bell>${this.svg('bell')}<span>Xabarlar</span></button>
         <button class="x-link" data-out>${this.svg('out')}<span>Chiqish</span></button>`;
    const bar = main.slice(0, 3).map(([href, icon, text]) => `<a href="${href}">${this.svg(icon)}${text}</a>`).join('')
      + `<button type="button" data-menu>${this.svg('menu')}Menyu</button>`;
    document.body.classList.add('x-app');
    document.body.classList.toggle('x-teacher', teacher);
    document.body.insertAdjacentHTML('beforeend',
      `<nav class="x-side" aria-label="Asosiy menyu"><a class="x-brand" href="${this.home(user)}"><span class="x-logo">U</span><span>Ustozxona</span></a>${side}</nav>
       ${teacher ? `<nav class="x-rail" aria-label="Boshqaruv">${manage.map(([href, icon, text]) => `<a href="${href}">${this.svg(icon)}${text}</a>`).join('')}</nav>` : ''}
       <nav class="x-bar" aria-label="Pastki menyu">${bar}</nav>`);
    document.querySelector('[data-out]').addEventListener('click', () => this.logout());
    document.querySelector('[data-menu]').addEventListener('click', (e) => {
      e.stopPropagation();
      document.body.classList.toggle('x-open');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.x-side') || e.target.closest('.x-side a')) document.body.classList.remove('x-open');
    });
    window.addEventListener('hashchange', () => this.mark());
    this.mark();
    this.notifications();
    if (teacher) {
      API.get('/shop/me/').then(({ data }) => this.brand({ ...data, name: data.name || user.full_name || 'Maktabim' })).catch(() => {});
    }
  },

  shell() {
    const user = this.user();
    if (user) return this.appShell(user);
    document.body.insertAdjacentHTML('afterbegin',
      `<header class="top"><nav class="wrap"><a class="logo" href="/">Ustoz<span>xona</span></a>
       <a class="nav" href="/courses.html">Kurslar</a><a class="nav" href="/auth.html">Kirish</a>
       <a class="btn sm" href="/auth.html?role=teacher&tab=register">Maktab ochish</a></nav></header>`);
  },
};
// Eski sahifalarga faqat tizimga kirgan foydalanuvchi uchun menyu qo'shiladi
if (U.user() || document.querySelector('link[href="/assets/css/u.css"]')) U.shell();
