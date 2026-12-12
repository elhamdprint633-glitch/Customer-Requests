/* Device-local width for the desktop sidebar. */
(() => {
    'use strict';
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    const widthKey = 'ALHAMD_SB_WIDTH_400';
    const defaultWidth = 256;
    const desktop = matchMedia('(min-width:768px)');
    const grip = document.createElement('div');
    grip.id = 'sidebarWidthGrip';
    grip.tabIndex = 0;
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-controls', sidebar.id);
    grip.setAttribute('aria-orientation', 'vertical');
    grip.setAttribute('aria-label', 'تغيير عرض القائمة الجانبية');
    document.body.append(grip);

    const style = document.createElement('style');
    style.textContent = `
      #sidebarWidthGrip{display:none}
      @media screen and (min-width:768px){
        body:not(.sb-collapsed) #sidebar{width:var(--sidebar-user-width145,16rem)!important}
        #sidebar{position:relative}
        #sidebarWidthGrip{display:block;position:fixed;width:8px;z-index:45;transform:translateX(-50%);
          cursor:ew-resize;touch-action:none;outline-offset:-3px}
        #sidebarWidthGrip[hidden]{display:none}
        #sidebarWidthGrip:focus-visible{outline:1px solid #5eead4}
        body.sb-edge-drag400,body.sb-edge-drag400 *{cursor:ew-resize!important;user-select:none!important}
        body.sb-edge-drag400 #sidebar{transition:none!important}
      }
    `;
    document.head.append(style);

    const maxWidth = () => Math.round(Math.min(480, innerWidth * .48));
    const clamp = width => Math.round(Math.max(176, Math.min(maxWidth(), width)));
    const collapsed = () => document.body.classList.contains('sb-collapsed');
    const locked = () => Boolean(document.querySelector('#lockScreenOverlay:not(.hidden)'));
    const openingSide = () => getComputedStyle(sidebar).direction === 'rtl' ? -1 : 1;
    let savedWidth = defaultWidth;
    try {
        const width = Number(localStorage.getItem(widthKey));
        if (width >= 176 && width <= 480) savedWidth = width;
    } catch {}
    let drag;

    function positionGrip() {
        const box = sidebar.getBoundingClientRect();
        grip.hidden = !desktop.matches || box.width <= 0 || box.height <= 0;
        if (grip.hidden) return;
        const edge = openingSide() === -1 ? box.left : box.right;
        grip.style.left = edge + 'px';
        grip.style.top = Math.max(0, box.top) + 'px';
        grip.style.height = Math.max(0, Math.min(innerHeight, box.bottom) - Math.max(0, box.top)) + 'px';
    }

    function showWidth(width) {
        const next = clamp(width);
        document.body.style.setProperty('--sidebar-user-width145', next + 'px');
        positionGrip();
        grip.setAttribute('aria-valuemin', '76');
        grip.setAttribute('aria-valuemax', String(maxWidth()));
        grip.setAttribute('aria-valuenow', String(collapsed() ? 76 : next));
        return next;
    }
    function setCollapsed(next) {
        if (collapsed() !== next) toggleSidebar();
    }
    function remember(width) {
        savedWidth = width;
        try { localStorage.setItem(widthKey, String(width)); } catch {}
    }
    function finish(cancel = false) {
        if (!drag) return;
        const previous = drag;
        drag = undefined;
        if (grip.hasPointerCapture(previous.id)) grip.releasePointerCapture(previous.id);
        if (cancel) {
            setCollapsed(previous.collapsed);
            showWidth(savedWidth);
        } else if (!collapsed() && previous.width != null) {
            remember(previous.width);
        }
        document.body.classList.remove('sb-edge-drag400');
    }

    grip.addEventListener('pointerdown', event => {
        if (!desktop.matches || locked() || drag || event.button !== 0 || event.pointerType === 'touch') return;
        drag = {
            id: event.pointerId, startX: event.clientX, startWidth: sidebar.getBoundingClientRect().width,
            collapsed: collapsed(), direction: openingSide()
        };
        grip.setPointerCapture(event.pointerId);
        document.body.classList.add('sb-edge-drag400');
        event.preventDefault();
    });
    grip.addEventListener('pointermove', event => {
        if (!drag || event.pointerId !== drag.id || locked()) return;
        const movement = (event.clientX - drag.startX) * drag.direction;
        if (drag.width == null && Math.abs(movement) < 4) return;
        const desired = drag.startWidth + movement;
        setCollapsed(desired < (collapsed() ? 156 : 132));
        drag.width = showWidth(desired);
    });
    grip.addEventListener('pointerup', event => { if (drag?.id === event.pointerId) finish(); });
    grip.addEventListener('pointercancel', () => finish(true));
    grip.addEventListener('lostpointercapture', () => finish(true));
    window.addEventListener('blur', () => finish(true));
    window.addEventListener('resize', () => { finish(true); showWidth(savedWidth); });
    window.addEventListener('keydown', event => {
        if (drag && event.key === 'Escape') {
            finish(true);
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);
    grip.addEventListener('keydown', event => {
        if (locked() || drag || !['ArrowLeft','ArrowRight','Home'].includes(event.key)) return;
        event.preventDefault();
        if (event.key === 'Home') {
            setCollapsed(false);
            remember(showWidth(defaultWidth));
            return;
        }
        const step = (event.key === 'ArrowLeft' ? -20 : 20) * openingSide();
        if (collapsed()) {
            if (step>0) { setCollapsed(false); showWidth(savedWidth); }
            return;
        }
        const desired = sidebar.getBoundingClientRect().width + step;
        if (desired < 176) { setCollapsed(true); showWidth(savedWidth); }
        else remember(showWidth(desired));
    });
    new MutationObserver(() => {
        positionGrip();
        if (!drag) grip.setAttribute('aria-valuenow', String(collapsed() ? 76 : clamp(savedWidth)));
    }).observe(document.body,{attributes:true,attributeFilter:['class']});
    new ResizeObserver(positionGrip).observe(sidebar);
    window.addEventListener('scroll', positionGrip, { passive: true });
    showWidth(savedWidth);
})();
