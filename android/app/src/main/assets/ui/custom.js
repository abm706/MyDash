/* ==========================================================
   custom.js — مكان إضافاتك الخاصة
   هذا الملف ينقرأ بعد app.js، فتقدر تستخدم window.MyDash:

     MyDash.on('speed', kmh => ...)       كل ما تتغير السرعة
     MyDash.on('location', loc => ...)    {lat, lon, speed, provider}
     MyDash.on('tick', date => ...)       كل ثانية
     MyDash.addCard('<b>نص</b>')          يضيف بطاقة في العمود الجانبي
     MyDash.launch('com.waze')            يفتح تطبيق
     MyDash.toast('رسالة')                رسالة صغيرة تحت
     MyDash.android                       كل أدوات التطبيق (Bridge.kt)
     MyDash.settings / MyDash.save()      الإعدادات

   عشان تجرب أي مثال تحت: احذف السطر اللي فوقه (يبدأ بـ /* ----)
   والسطر اللي تحته (فيه نجمة وشرطة مائلة).
   ========================================================== */

/* ---- مثال 1: تنبيه لما تتعدى سرعة معينة ----
(function () {
  const LIMIT = 120;
  let warned = false;
  MyDash.on('speed', kmh => {
    if (kmh > LIMIT && !warned) { MyDash.toast('⚠️ تجاوزت ' + LIMIT + ' كم/س'); warned = true; }
    if (kmh < LIMIT - 10) warned = false;
  });
})();
*/

/* ---- مثال 2: بطاقة عدّاد مسافة الرحلة ----
(function () {
  const card = MyDash.addCard('<div style="color:var(--muted);font-size:12px">مسافة الرحلة</div><div id="trip" style="font-size:28px">0.0 كم</div>', { flex: '.6' });
  let last = null, km = 0;
  MyDash.on('location', l => {
    if (l.provider !== 'gps') return;
    if (last) {
      const R = 6371, toRad = d => d * Math.PI / 180;
      const dLat = toRad(l.lat - last.lat), dLon = toRad(l.lon - last.lon);
      const a = Math.sin(dLat/2)**2 + Math.cos(toRad(last.lat)) * Math.cos(toRad(l.lat)) * Math.sin(dLon/2)**2;
      const d = 2 * R * Math.asin(Math.sqrt(a));
      if (d < 1) km += d;   // نتجاهل القفزات الغلط
    }
    last = l;
    card.querySelector('#trip').textContent = km.toFixed(1) + ' كم';
  });
})();
*/

/* ---- مثال 3: زر يفتح الملاحة لمكان معيّن في خرائط قوقل ----
MyDash.addCard('<button class="btn" id="goHome">🏠 خذني للبيت</button>', { flex: '.4' });
document.getElementById('goHome').onclick = () =>
  MyDash.android.openUri('google.navigation:q=24.7136,46.6753', 'com.google.android.apps.maps');
*/
