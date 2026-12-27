/**
 * layout.js — comportamentos globais de navegação
 * Sidebar colapsável, overlay mobile, página ativa no nav.
 */

// SVG icons inline (evita dependência externa)
const ICONS = {
  home: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5L10 3l7 6.5V17a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z"/><path d="M7 18v-6h6v6"/></svg>`,
  funcoes: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="7" r="3"/><path d="M5 17c0-2.76 2.24-5 5-5s5 2.24 5 5"/></svg>`,
  ministerios: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="9" width="16" height="9" rx="1"/><path d="M5 9V6a1 1 0 011-1h8a1 1 0 011 1v3"/><path d="M10 3v3"/></svg>`,
  voluntarios: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="3"/><path d="M1 17c0-2.76 2.24-5 5-5h2"/><circle cx="14" cy="12" r="3"/><path d="M11 18.5c0-1.65 1.35-3 3-3s3 1.35 3 3"/></svg>`,
  escalas: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="14" rx="2"/><path d="M14 2v4M6 2v4M3 9h14"/><path d="M7 13h2M11 13h2M7 16h2"/></svg>`,
  collapse: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5l-5 5 5 5"/></svg>`,
  expand: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5l5 5-5 5"/></svg>`,
  menu: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 5h14M3 10h14M3 15h14"/></svg>`,
  close: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>`,
  search: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="8.5" r="5"/><path d="M15 15l-3-3"/></svg>`,
};

// Monta a sidebar completa via JS (único lugar para manter)
function montarLayout(paginaAtiva) {
  const navItems = [
    { id: 'home',         label: 'Início',      href: 'index.html',       icon: ICONS.home },
    { id: 'funcoes',      label: 'Funções',      href: 'funcoes.html',     icon: ICONS.funcoes },
    { id: 'ministerios',  label: 'Ministérios',  href: 'ministerios.html', icon: ICONS.ministerios },
    { id: 'voluntarios',  label: 'Voluntários',  href: 'voluntarios.html', icon: ICONS.voluntarios },
    { id: 'escalas',      label: 'Escalas',      href: 'escalas.html',     icon: ICONS.escalas },
  ];

  const colapsado = localStorage.getItem('sidebar-collapsed') === 'true';

  const sidebar = document.getElementById('sidebar');
  const toggleBtn = document.getElementById('sidebar-toggle');
  const overlay = document.getElementById('mobile-overlay');
  const mobileMenuBtn = document.getElementById('btn-mobile-menu');

  if (!sidebar) return;

  // Aplica estado salvo
  if (colapsado) sidebar.classList.add('collapsed');
  atualizarToggleIcon();

  // Injeta ícones de busca nos search-box
  document.querySelectorAll('.search-box').forEach(box => {
    const icon = document.createElement('span');
    icon.className = 'search-box-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = ICONS.search;
    box.prepend(icon);
  });

  // Marca item ativo
  document.querySelectorAll('.nav-item').forEach(item => {
    if (item.dataset.page === paginaAtiva) item.classList.add('active');
  });

  // Toggle sidebar (desktop)
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('collapsed');
      localStorage.setItem('sidebar-collapsed', sidebar.classList.contains('collapsed'));
      atualizarToggleIcon();
    });
  }

  // Mobile: abrir sidebar
  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      sidebar.classList.add('mobile-open');
      overlay && overlay.classList.add('active');
    });
  }

  // Fechar ao clicar no overlay
  if (overlay) {
    overlay.addEventListener('click', fecharMobileSidebar);
  }

  // Fechar ao pressionar Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') fecharMobileSidebar();
  });

  function fecharMobileSidebar() {
    sidebar.classList.remove('mobile-open');
    overlay && overlay.classList.remove('active');
  }

  function atualizarToggleIcon() {
    if (!toggleBtn) return;
    toggleBtn.innerHTML = sidebar.classList.contains('collapsed') ? ICONS.expand : ICONS.collapse;
    toggleBtn.setAttribute('aria-label',
      sidebar.classList.contains('collapsed') ? 'Expandir menu' : 'Recolher menu');
  }
}
