let trendsChart = null;
let paretoChart = null;

function initAnalyticsCharts() {
  if (!window.analyticsData || typeof Chart === 'undefined' || !window.financeCharts) return;

  // 1. 6-Month Trends Multi-Line Chart
  const trendsEl = document.getElementById('trendsChart');
  if (trendsEl && window.analyticsData.trends) {
    if (trendsChart) {
      trendsChart.destroy();
      trendsChart = null;
    }

    const t = window.analyticsData.trends;
    const datasets = [
      {
        label: 'Доходы',
        data: t.income,
        borderColor: '#1b5e3f',
        backgroundColor: 'rgba(27, 94, 63, 0.08)',
        fill: true,
        tension: 0.3,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: '#1b5e3f',
      },
      {
        label: 'Расходы',
        data: t.expense,
        borderColor: '#e07a5f',
        backgroundColor: 'transparent',
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 4,
        pointBackgroundColor: '#e07a5f',
      },
      {
        label: 'Сбережения',
        data: t.savings,
        borderColor: '#3b82f6',
        backgroundColor: 'transparent',
        tension: 0.3,
        borderWidth: 1.8,
        borderDash: [5, 4],
        pointRadius: 3,
        pointBackgroundColor: '#3b82f6',
      },
    ];

    trendsChart = window.financeCharts.multiLine(trendsEl, t.labels, datasets);
  }

  // 2. Pareto Donut Chart (Бублик структуры трат)
  const paretoEl = document.getElementById('paretoChart');
  if (paretoEl && window.analyticsData.pareto) {
    if (paretoChart) {
      paretoChart.destroy();
      paretoChart = null;
    }

    const p = window.analyticsData.pareto;
    // Filter non-zero items
    const nonZeroIndices = [];
    p.values.forEach((v, idx) => {
      if (v > 0) nonZeroIndices.push(idx);
    });

    if (nonZeroIndices.length > 0) {
      const activeLabels = nonZeroIndices.map((i) => p.labels[i]);
      const activeValues = nonZeroIndices.map((i) => p.values[i]);
      const palette = window.PARETO_COLORS || [
        '#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444',
        '#06b6d4', '#ec4899', '#f97316', '#6366f1', '#14b8a6',
        '#84cc16', '#64748b'
      ];
      const activeColors = nonZeroIndices.map((_, idx) => palette[idx % palette.length]);

      paretoChart = window.financeCharts.doughnut(paretoEl, activeLabels, activeValues, activeColors);

      // Colorize the dots in the legend list
      document.querySelectorAll('.donut-legend-dot').forEach((dot, idx) => {
        dot.style.backgroundColor = palette[idx % palette.length];
      });
    } else {
      const emptyNote = document.createElement('div');
      emptyNote.className = 'chart-empty-note';
      emptyNote.textContent = 'Нет расходов за текущий месяц для построения структуры';
      const box = paretoEl.closest('.chart-box');
      if (box) box.replaceWith(emptyNote);
    }
  }

  // 3. AI review async loader & refresh button listener
  const btnRefresh = document.getElementById('btnRefreshAi');
  const reviewContent = document.getElementById('aiReviewText');
  const reviewBadge = document.getElementById('aiReviewBadge');

  async function fetchAiReview(force = false) {
    if (!reviewContent) return;
    if (btnRefresh) {
      btnRefresh.disabled = true;
      btnRefresh.innerHTML = '<span>Анализирую...</span>';
    }
    try {
      const url = force ? '/analytics/refresh-ai?force=1' : '/analytics/refresh-ai';
      const resp = await fetch(url, { method: 'POST' });
      const data = await resp.json();
      if (data.success && data.text) {
        reviewContent.innerHTML = data.text;
        reviewContent.removeAttribute('data-auto-load');
        const errBox = document.getElementById('aiReviewError');
        if (errBox) {
          if (data.error_hint) {
            errBox.textContent = '⚠️ ' + data.error_hint;
            errBox.style.display = 'block';
          } else {
            errBox.style.display = 'none';
          }
        }
        if (reviewBadge && data.model) {
          reviewBadge.textContent = '✨ ' + data.model;
          reviewBadge.className = data.is_ai_live ? 'badge badge-ok' : (data.error_hint ? 'badge badge-danger' : 'badge badge-neutral');
        }
      } else if (data.error) {
        reviewContent.innerHTML = '<p class="muted">Не удалось получить ответ ИИ: ' + data.error + '</p>';
      }
    } catch (e) {
      console.error('Error loading AI audit:', e);
      reviewContent.innerHTML = '<p class="muted">Не удалось связаться с сервером. Нажмите «Обновить аудит» для повтора.</p>';
    } finally {
      if (btnRefresh) {
        btnRefresh.disabled = false;
        btnRefresh.innerHTML = '✨ Обновить аудит';
      }
    }
  }

  if (reviewContent && reviewContent.hasAttribute('data-auto-load')) {
    fetchAiReview();
  }

  if (btnRefresh) {
    btnRefresh.addEventListener('click', () => fetchAiReview(true));
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAnalyticsCharts);
} else {
  initAnalyticsCharts();
}
