/* ===================================
   GOOGLE ANALYTICS 4 (GA4)
=================================== */

(function () {
  // Cole aqui o ID da métrica gerado no GA4 (formato: 'G-XXXXXXXXXX').
  // Enquanto estiver vazio, nenhum script do Google é carregado.
  const GA_MEASUREMENT_ID = "G-E1RNDG3YBK";

  // Só mede visitas no domínio oficial (evita contar testes locais).
  const DOMINIOS_PRODUCAO = ["franpereiracorretora.com.br"];

  if (!GA_MEASUREMENT_ID || !DOMINIOS_PRODUCAO.includes(window.location.hostname)) {
    return;
  }

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_MEASUREMENT_ID;
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };

  window.gtag("js", new Date());
  window.gtag("config", GA_MEASUREMENT_ID);
})();
