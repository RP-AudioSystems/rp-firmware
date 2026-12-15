(function () {
  // Mobiel menu
  var knop = document.querySelector('.menu-btn');
  var menu = document.getElementById('menu');
  if (knop && menu) {
    knop.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      knop.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        menu.classList.remove('open');
        knop.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Offerteformulier
  var form = document.getElementById('formulier');
  if (!form) return;
  var fout = document.getElementById('fout');
  var bedankt = document.getElementById('bedankt');
  var verstuur = form.querySelector('button[type=submit]');

  function toonFout(tekst) {
    fout.textContent = tekst;
    fout.style.display = 'block';
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    fout.style.display = 'none';

    var naam = form.naam.value.trim();
    var mail = form.email.value.trim();
    var bericht = form.bericht.value.trim();
    if (!naam || !mail || !bericht) { toonFout('Vul uw naam, e-mailadres en een korte omschrijving in.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { toonFout('Controleer uw e-mailadres.'); form.email.focus(); return; }
    if (!form.akkoord.checked) { toonFout('Geef akkoord op de privacyverklaring om de aanvraag te versturen.'); return; }

    verstuur.disabled = true;
    verstuur.textContent = 'Bezig met versturen…';

    fetch(form.action, {
      method: 'POST',
      body: new FormData(form),
      headers: { 'Accept': 'application/json' }
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        if (data && data.ok) {
          Array.prototype.forEach.call(form.children, function (el) {
            if (el !== bedankt) el.style.display = 'none';
          });
          bedankt.style.display = 'block';
          bedankt.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          toonFout((data && data.melding) || 'Versturen is niet gelukt. Probeer het later opnieuw of neem telefonisch contact op.');
          verstuur.disabled = false;
          verstuur.textContent = 'Verstuur aanvraag';
        }
      })
      .catch(function () {
        toonFout('Geen verbinding. Controleer uw internet en probeer het opnieuw.');
        verstuur.disabled = false;
        verstuur.textContent = 'Verstuur aanvraag';
      });
  });
})();
