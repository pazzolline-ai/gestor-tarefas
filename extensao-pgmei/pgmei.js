// O CNPJ vem depois do # do endereço, parte que o navegador não envia ao site.
// Só preenche o campo: o "Continuar" e o desafio do hCaptcha ficam com a pessoa.
(() => {
  const m = location.hash.match(/^#gt-cnpj=(\d{14})$/);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  const v = m[1].replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  let n = 0;
  const tenta = () => {
    const c = document.querySelector('#cnpj');
    if (c && c.value !== v) {
      if (c.value.replace(/\D/g, '') && n > 0) return; // a pessoa já começou a digitar
      c.focus(); c.value = v;
      c.dispatchEvent(new Event('input', { bubbles: true }));
      c.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (++n < 6) setTimeout(tenta, 300); // a máscara do site pode limpar o campo ao carregar
  };
  tenta();
})();
