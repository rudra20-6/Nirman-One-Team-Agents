const content = document.getElementById('page-content');
const modal = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalContent = document.getElementById('modal-content');
const toastRegion = document.getElementById('toast-region');

const state = {
  page: 'dashboard',
  beneficiaries: [],
  programs: [],
  dashboard: null,
  profile: null,
  currentAssessment: null,
  programDetail: null,
  profileTab: 'overview',
  search: '',
  searchTimer: null,
};

const pageTitles = {
  dashboard: 'Dashboard',
  beneficiaries: 'Beneficiaries',
  programs: 'Programs',
  eligibility: 'Eligibility',
  reports: 'Reports',
};

document.getElementById('today').textContent = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
}).format(new Date());

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function formatStatus(status) {
  return String(status || 'unknown')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusPill(status) {
  const safeStatus = escapeHtml(status || 'unknown');
  return `<span class="status-pill ${safeStatus}">${escapeHtml(formatStatus(status))}</span>`;
}

async function api(path, options = {}) {
  const request = { ...options, headers: { ...(options.headers || {}) } };
  if (request.body !== undefined) {
    request.headers['Content-Type'] = 'application/json';
    request.body = JSON.stringify(request.body);
  }
  const response = await fetch(`/api${path}`, request);
  if (response.status === 204) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || `Request failed (${response.status})`);
  }
  return result;
}

window.apiRequest = api;

function showToast(message, isError = false) {
  const toast = document.createElement('div');
  toast.className = `toast${isError ? ' error' : ''}`;
  toast.textContent = message;
  toastRegion.appendChild(toast);
  window.setTimeout(() => toast.remove(), 4000);
}

function showError(error) {
  showToast(error.message || 'Something went wrong. Please try again.', true);
}

function loading() {
  content.innerHTML = '<div class="loading-state"><span class="spinner"></span>Loading your workspace…</div>';
}

function pageHeading(title, subtitle, action = '') {
  return `<div class="page-heading"><div><p class="eyebrow">NIRMAAN ONE PLATFORM</p><h1>${escapeHtml(title)}</h1><p class="page-subtitle">${escapeHtml(subtitle)}</p></div>${action ? `<div class="heading-actions">${action}</div>` : ''}</div>`;
}

function emptyState(title, message, action = '') {
  return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${escapeHtml(message)}${action ? `<div style="margin-top:14px">${action}</div>` : ''}</div>`;
}

function statCard(label, value, note, icon, tone = '') {
  return `<article class="stat-card"><div><div class="stat-label">${escapeHtml(label)}</div><div class="stat-value">${escapeHtml(value)}</div><div class="stat-foot">${escapeHtml(note)}</div></div><span class="stat-icon ${tone}">${icon}</span></article>`;
}

function setNav(page) {
  state.page = page;
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.page === page);
  });
  document.getElementById('current-section').textContent = pageTitles[page] || 'Beneficiary profile';
  document.getElementById('sidebar').classList.remove('open');
}

function navigate(page) {
  setNav(page);
  state.profile = null;
  state.search = '';
  loading();
  if (page === 'dashboard') return loadDashboard();
  if (page === 'beneficiaries') return loadBeneficiaries();
  if (page === 'programs') return loadPrograms();
  if (page === 'eligibility') return loadEligibility();
  if (page === 'reports') return loadReports();
}

function renderDashboard(dashboard) {
  const summary = dashboard;
  const programSummary = summary.program_summary || [];
  const maxEnrollment = Math.max(1, ...programSummary.map((program) => Number(program.beneficiaries)));
  const bars = programSummary.length
    ? programSummary.map((program) => `
      <div class="program-bar-item">
        <span class="program-bar-name" title="${escapeHtml(program.name)}">${escapeHtml(program.name)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, (Number(program.beneficiaries) / maxEnrollment) * 100)}%"></div></div>
        <span class="bar-count">${escapeHtml(program.beneficiaries)}</span>
      </div>`).join('')
    : '<div class="empty-inline">Create a program to see enrollment progress.</div>';
  const activity = (summary.recent_activity || []).length
    ? summary.recent_activity.map((item) => `
      <div class="activity-item">
        <span class="activity-dot">${item.status === 'completed' ? '✓' : '•'}</span>
        <div><div class="activity-text"><strong>${escapeHtml(item.beneficiary_name)}</strong> · ${escapeHtml(item.title)}</div><div class="activity-time">${formatDate(item.occurred_at)}</div></div>
      </div>`).join('')
    : '<div class="empty-inline">Recent enrollments, milestones, and referrals will appear here.</div>';

  content.innerHTML = `
    <section class="welcome-banner">
      <div class="welcome-copy"><p class="eyebrow">YOUR COMMUNITY, YOUR IMPACT</p><h1>Welcome to Nirmaan One Platform</h1><p>Empowering lives. Tracking journeys. Creating brighter futures.</p></div>
      <div class="welcome-aside">Together for a stronger tomorrow.<strong>Every journey matters.</strong></div>
    </section>
    <div class="stats-grid">
      ${statCard('Total beneficiaries', summary.beneficiaries, 'People in your workspace', '♙')}
      ${statCard('Programs available', summary.programs, 'Programs in your workspace', '▦', 'gold')}
      ${statCard('Currently enrolled', summary.active_enrollments, 'Active program journeys', '↗', 'blue')}
      ${statCard('Programs completed', summary.completed_enrollments, `${summary.pending_referrals} referrals awaiting review`, '✳', 'purple')}
    </div>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-head"><div><h2>Beneficiaries by program</h2><p class="panel-caption">Enrollment distribution across active programs</p></div><button class="text-button" data-page="programs">View programs →</button></div>
        <div class="program-bars">${bars}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><h2>Recent activity</h2><p class="panel-caption">Latest updates across beneficiary journeys</p></div><button class="text-button" data-page="beneficiaries">View all →</button></div>
        <div class="activity-list">${activity}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><h2>Journey progress</h2><p class="panel-caption">Milestones recorded across all programs</p></div></div>
        <div class="program-bars">
          <div class="program-bar-item"><span class="program-bar-name">Completed milestones</span><div class="bar-track"><div class="bar-fill" style="width:${summary.milestones ? (summary.completed_milestones / summary.milestones) * 100 : 0}%"></div></div><span class="bar-count">${escapeHtml(summary.completed_milestones)}</span></div>
          <div class="program-bar-item"><span class="program-bar-name">Pending milestones</span><div class="bar-track"><div class="bar-fill" style="width:${summary.milestones ? ((summary.milestones - summary.completed_milestones) / summary.milestones) * 100 : 0}%;background:#dfb658"></div></div><span class="bar-count">${escapeHtml(summary.milestones - summary.completed_milestones)}</span></div>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><h2>Needs attention</h2><p class="panel-caption">Follow up on the next step</p></div></div>
        <div class="activity-item"><span class="activity-dot">↗</span><div class="activity-text"><strong>${escapeHtml(summary.pending_referrals)}</strong> referrals waiting for a response<div class="activity-time">Review from a beneficiary profile</div></div></div>
        <div class="activity-item"><span class="activity-dot">◎</span><div class="activity-text"><strong>${escapeHtml(summary.milestones - summary.completed_milestones)}</strong> milestones still in progress<div class="activity-time">Update progress from a beneficiary profile</div></div></div>
      </section>
    </div>`;
}

async function loadDashboard() {
  try {
    state.dashboard = await window.ReportsApi.dashboard();
    renderDashboard(state.dashboard);
  } catch (error) {
    content.innerHTML = `<div class="notice">${escapeHtml(error.message)}. Check the API and database connection, then refresh.</div>`;
  }
}

function beneficiaryTable(beneficiaries, includeAction = true) {
  if (!beneficiaries.length) {
    const action = state.search
      ? ''
      : '<button class="button button-primary" data-action="new-beneficiary">+ Add beneficiary</button>';
    return emptyState(state.search ? 'No matching beneficiaries' : 'No beneficiaries yet', state.search ? 'Try another name or clear the search.' : 'Add someone to begin tracking their program journey.', action);
  }
  return `<div class="table-wrap"><table><thead><tr><th>BENEFICIARY</th><th>DATE ADDED</th><th>PROGRAMS</th><th>JOURNEY</th>${includeAction ? '<th>ACTION</th>' : ''}</tr></thead><tbody>${beneficiaries.map((person) => `
    <tr>
      <td><div class="person-cell"><span class="person-avatar">${escapeHtml(initials(person.full_name))}</span>${escapeHtml(person.full_name)}</div></td>
      <td>${formatDate(person.created_at)}</td>
      <td>${escapeHtml(person.enrollment_count ?? '—')}</td>
      <td>${statusPill(person.journey_status || 'registered')}</td>
      ${includeAction ? `<td><button class="text-button" data-action="open-profile" data-id="${escapeHtml(person.id)}">View profile →</button></td>` : ''}
    </tr>`).join('')}</tbody></table></div>`;
}

async function loadBeneficiaries() {
  try {
    const [people, programs] = await Promise.all([
      window.BeneficiaryApi.list(state.search),
      state.programs.length ? Promise.resolve(state.programs) : window.ProgramApi.list(),
    ]);
    state.beneficiaries = people;
    state.programs = programs;
    content.innerHTML = `
      ${pageHeading('Beneficiaries', 'Search, manage, and follow each beneficiary’s program journey.', '<button class="button button-primary" data-action="new-beneficiary">+ Add beneficiary</button>')}
      <section class="panel">
        <div class="panel-toolbar"><label class="search-box"><span class="search-symbol">⌕</span><input id="beneficiary-search" type="search" value="${escapeHtml(state.search)}" placeholder="Search by name…" aria-label="Search beneficiaries"></label><span class="panel-caption">${people.length} ${people.length === 1 ? 'beneficiary' : 'beneficiaries'} shown</span></div>
        ${beneficiaryTable(people)}
      </section>`;
  } catch (error) {
    content.innerHTML = `<div class="notice">${escapeHtml(error.message)}. Please try again.</div>`;
  }
}

function programCard(program, counts = {}) {
  const ruleCount = Object.keys(program.eligibility_rules || {}).length;
  return `<article class="program-card">
    <div class="program-card-top"><span class="program-symbol">▦</span><button class="action-menu" aria-label="Edit ${escapeHtml(program.name)}" data-action="edit-program" data-id="${escapeHtml(program.id)}">···</button></div>
    <h3>${escapeHtml(program.name)}</h3><p>${escapeHtml(program.description || 'No program description added yet.')}</p>
    <div class="program-card-meta">${program.program_code ? `<span>${escapeHtml(program.program_code)}</span>` : ''}<span class="status-pill ${escapeHtml(program.status || 'active')}">${escapeHtml(formatStatus(program.status || 'active'))}</span>${ruleCount ? `<span>${ruleCount} eligibility ${ruleCount === 1 ? 'rule' : 'rules'}</span>` : '<span>No eligibility rules</span>'}</div>
    <div class="program-metrics"><div class="program-metric"><strong>${escapeHtml(counts.beneficiaries ?? 0)}</strong><span>Beneficiaries</span></div><div class="program-metric"><strong>${escapeHtml(counts.active ?? 0)}</strong><span>Active</span></div><div class="program-metric"><strong>${escapeHtml(counts.completed ?? 0)}</strong><span>Completed</span></div></div>
    <div class="program-card-actions"><button class="text-button" data-action="view-program-beneficiaries" data-id="${escapeHtml(program.id)}">View details →</button><button class="text-button" data-action="delete-program" data-id="${escapeHtml(program.id)}" aria-label="Delete ${escapeHtml(program.name)}">Delete</button></div>
  </article>`;
}

async function loadPrograms() {
  try {
    const [programs, dashboard] = await Promise.all([
      window.ProgramApi.list(),
      window.ReportsApi.dashboard(),
    ]);
    state.programs = programs;
    state.dashboard = dashboard;
    const counts = new Map((dashboard.program_summary || []).map((item) => [item.id, item]));
    content.innerHTML = `
      ${pageHeading('Programs', 'Manage programs and see how beneficiaries are progressing.', '<button class="button button-primary" data-action="new-program">+ Add program</button>')}
      ${programs.length ? `<div class="program-grid">${programs.map((program) => programCard(program, counts.get(program.id) || {})).join('')}</div>` : `<section class="panel">${emptyState('No programs yet', 'Create a program before enrolling beneficiaries.', '<button class="button button-primary" data-action="new-program">+ Create program</button>')}</section>`}`;
  } catch (error) {
    content.innerHTML = `<div class="notice">${escapeHtml(error.message)}. Please try again.</div>`;
  }
}

async function loadProgramBeneficiaries(id) {
  loading();
  try {
    const [program, beneficiaries] = await Promise.all([
      window.ProgramApi.get(id),
      window.ProgramApi.beneficiaries(id),
    ]);
    state.programDetail = program;
    state.page = 'programs';
    document.getElementById('current-section').textContent = 'Programs';
    content.innerHTML = `
      <div class="page-heading"><div><button class="text-button" data-action="back-programs">← All programs</button><p class="eyebrow" style="margin-top:13px">PROGRAM DETAILS</p><h1>${escapeHtml(program.name)}</h1><p class="page-subtitle">${escapeHtml(program.description || 'No program description added yet.')}</p></div><div class="heading-actions"><button class="button button-secondary" data-action="edit-program" data-id="${escapeHtml(program.id)}">Edit program</button></div></div>
      <section class="panel"><div class="panel-head"><div><h2>Enrolled beneficiaries</h2><p class="panel-caption">${beneficiaries.length} ${beneficiaries.length === 1 ? 'beneficiary' : 'beneficiaries'} enrolled in this program</p></div></div>
        ${beneficiaries.length ? `<div class="table-wrap"><table><thead><tr><th>BENEFICIARY</th><th>ENROLLED</th><th>MILESTONES</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>${beneficiaries.map((person) => `<tr><td><div class="person-cell"><span class="person-avatar">${escapeHtml(initials(person.full_name))}</span>${escapeHtml(person.full_name)}</div></td><td>${formatDate(person.started_on)}</td><td>${escapeHtml(person.completed_milestones)} / ${escapeHtml(person.milestones)} completed</td><td>${statusPill(person.status)}</td><td><button class="text-button" data-action="open-profile" data-id="${escapeHtml(person.id)}">View profile →</button></td></tr>`).join('')}</tbody></table></div>` : emptyState('No one enrolled yet', 'Open a beneficiary profile to enroll them in this program.')}</section>`;
  } catch (error) {
    showError(error);
    await loadPrograms();
  }
}

async function openProfile(id) {
  loading();
  try {
    const [profile, programs] = await Promise.all([
      window.BeneficiaryApi.get(id),
      window.ProgramApi.list(),
    ]);
    state.profile = profile;
    state.currentAssessment = null;
    state.programs = programs;
    state.profileTab = 'overview';
    setNav('beneficiaries');
    renderProfile();
  } catch (error) {
    showError(error);
    navigate('beneficiaries');
  }
}

function enrollmentCard(enrollment) {
  const milestones = enrollment.milestones || [];
  const options = ['active', 'completed', 'exited'].map((status) => `<option value="${status}" ${status === enrollment.status ? 'selected' : ''}>${escapeHtml(formatStatus(status))}</option>`).join('');
  return `<article class="enrollment-card">
    <div class="enrollment-head"><div><h3>${escapeHtml(enrollment.program_name)}</h3><span class="enrollment-date">Started ${formatDate(enrollment.started_on)}</span></div>${statusPill(enrollment.status)}</div>
    ${milestones.length ? `<ul class="milestone-list">${milestones.map((milestone) => `
      <li class="milestone-row"><button class="milestone-check ${milestone.completed_at ? 'done' : ''}" data-action="toggle-milestone" data-id="${escapeHtml(milestone.id)}" data-completed="${Boolean(milestone.completed_at)}" aria-label="${milestone.completed_at ? 'Mark incomplete' : 'Mark complete'}">${milestone.completed_at ? '✓' : ''}</button><span>${escapeHtml(milestone.title)}${milestone.description ? `<br><span class="panel-caption">${escapeHtml(milestone.description)}</span>` : ''}</span><button class="text-button" data-action="delete-milestone" data-id="${escapeHtml(milestone.id)}" aria-label="Delete milestone">×</button></li>`).join('')}</ul>` : '<div class="empty-inline">No milestones recorded for this program.</div>'}
    <div class="enrollment-actions">
      <button class="button button-secondary button-small" data-action="add-milestone" data-id="${escapeHtml(enrollment.id)}">+ Add milestone</button>
      <label class="form-field"><span class="eyebrow" style="margin:0">STATUS</span><select class="form-control enrollment-status" data-id="${escapeHtml(enrollment.id)}" aria-label="Enrollment status">${options}</select></label>
      <button class="button button-danger button-small" data-action="delete-enrollment" data-id="${escapeHtml(enrollment.id)}">Remove</button>
    </div>
  </article>`;
}

function journeyTimeline(journey) {
  if (!journey.length) return emptyState('Journey starts here', 'Enroll this beneficiary in a program to track progress.');
  return `<div class="journey-list">${journey.map((item) => `
    <div class="journey-item"><span class="journey-marker">${item.type === 'milestone_completed' ? '✓' : item.type === 'referral_created' ? '↗' : '•'}</span>
      <div><div class="journey-title">${escapeHtml(item.title)}</div>${item.description ? `<div class="panel-caption">${escapeHtml(item.description)}</div>` : ''}<div class="journey-date">${formatDate(item.occurred_at)}${item.status ? ` · ${escapeHtml(formatStatus(item.status))}` : ''}</div></div>
    </div>`).join('')}</div>`;
}

function referralsPanel(profile) {
  const referrals = profile.referrals || [];
  const fromOptions = (profile.enrollments || []).map((enrollment) => `<option value="${escapeHtml(enrollment.id)}">${escapeHtml(enrollment.program_name)}</option>`).join('');
  const programOptions = state.programs.map((program) => `<option value="${escapeHtml(program.id)}">${escapeHtml(program.name)}</option>`).join('');
  return `<section class="panel"><div class="panel-head"><div><h2>Program referrals</h2><p class="panel-caption">Refer this beneficiary to a next-step program</p></div></div>
    ${state.programs.length ? `<form class="inline-form" data-form-kind="referral" data-beneficiary-id="${escapeHtml(profile.id)}">
      <div class="form-field"><label for="referral-program">Program</label><select class="form-control" id="referral-program" name="target_program_id" required><option value="">Choose a program…</option>${programOptions}</select></div>
      <div class="form-field"><label for="referral-from">From program (optional)</label><select class="form-control" id="referral-from" name="from_enrollment_id"><option value="">Not specified</option>${fromOptions}</select></div>
      <div class="form-field full-width"><label for="referral-notes">Notes (optional)</label><input class="form-control" id="referral-notes" name="notes" maxlength="2000" placeholder="Add context for the receiving program"></div>
      <button class="button button-primary" type="submit">Create referral</button>
    </form>` : '<div class="empty-inline">Add a program before creating a referral.</div>'}
    ${referrals.length ? referrals.map((referral) => `<div class="referral-row"><div><div class="referral-name">${escapeHtml(referral.target_program_name)}</div><div class="referral-note">${escapeHtml(referral.notes || 'No notes')} · ${formatDate(referral.created_at)}</div></div><div>${referral.status === 'pending' ? `<button class="button button-secondary button-small" data-action="referral-status" data-id="${escapeHtml(referral.id)}" data-status="accepted">Accept</button> <button class="button button-secondary button-small" data-action="referral-status" data-id="${escapeHtml(referral.id)}" data-status="declined">Decline</button>` : statusPill(referral.status)}</div></div>`).join('') : '<div class="empty-inline">No referrals yet.</div>'}
  </section>`;
}

function renderProfile() {
  const profile = state.profile;
  if (!profile) return;
  const tabs = [
    ['overview', 'Overview'],
    ['journey', 'Journey'],
    ['programs', 'Programs & milestones'],
    ['eligibility', 'Eligibility'],
  ];
  const tabBar = `<div class="tab-list" role="tablist">${tabs.map(([id, label]) => `<button role="tab" aria-selected="${state.profileTab === id}" class="tab-button ${state.profileTab === id ? 'active' : ''}" data-action="profile-tab" data-tab="${id}">${label}</button>`).join('')}</div>`;
  let tabContent;
  if (state.profileTab === 'journey') {
    tabContent = `<section class="panel"><div class="panel-head"><div><h2>Beneficiary journey</h2><p class="panel-caption">A timeline of the milestones and transitions recorded for this beneficiary.</p></div></div>${journeyTimeline(profile.journey || [])}</section>`;
  } else if (state.profileTab === 'eligibility') {
    const enrolledIds = new Set((profile.enrollments || []).map((enrollment) => enrollment.program_id));
    const availablePrograms = state.programs.filter((program) => (
      program.status === 'active' && !enrolledIds.has(program.id)
    ));
    const selectedAssessment = state.currentAssessment;
    tabContent = `<section class="panel">
      <div class="panel-head"><div><h2>Check eligibility</h2><p class="panel-caption">Evaluate configured rules before enrolling this beneficiary in a next-step program.</p></div></div>
      ${availablePrograms.length ? `<form class="inline-form single" data-form-kind="eligibility" data-beneficiary-id="${escapeHtml(profile.id)}">
        <div class="form-field"><label for="eligibility-program">Program</label><select class="form-control" id="eligibility-program" name="program_id" required><option value="">Choose a program…</option>${availablePrograms.map((program) => `<option value="${escapeHtml(program.id)}">${escapeHtml(program.name)}</option>`).join('')}</select></div>
        <button class="button button-primary" type="submit">Check eligibility</button>
      </form>` : emptyState('No next-step programs', 'Create another program or update this beneficiary’s education and placement details.')}
      ${selectedAssessment ? `<div class="eligibility-result ${selectedAssessment.eligible ? 'eligible' : 'ineligible'}">
        <div class="eligibility-result-heading"><strong>${selectedAssessment.eligible ? 'Eligible' : 'Not eligible'}${selectedAssessment.program_name ? ` · ${escapeHtml(selectedAssessment.program_name)}` : ''}</strong>${selectedAssessment.eligible ? '<button class="button button-primary button-small" data-action="enroll-assessed">Enroll</button>' : ''}</div>
        <ul class="eligibility-checks">${selectedAssessment.checks.map((check) => `<li class="${check.passed ? 'passed' : 'failed'}"><span>${check.passed ? '✓' : '×'}</span><div><strong>${escapeHtml(check.label)}</strong><small>${escapeHtml(check.message)}</small></div></li>`).join('')}</ul>
      </div>` : ''}
    </section>
    ${(profile.eligibility_assessments || []).length ? `<section class="panel"><div class="panel-head"><div><h2>Recent eligibility checks</h2><p class="panel-caption">Saved assessment history</p></div></div>${profile.eligibility_assessments.slice(0, 5).map((assessment) => `<div class="referral-row"><div><div class="referral-name">${escapeHtml(assessment.program_name)}</div><div class="referral-note">${formatDate(assessment.assessed_at)}</div></div>${statusPill(assessment.eligible ? 'eligible' : 'not_eligible')}</div>`).join('')}</section>` : ''}`;
  } else if (state.profileTab === 'programs') {
    const enrolledIds = new Set((profile.enrollments || []).map((enrollment) => enrollment.program_id));
    const availablePrograms = state.programs.filter((program) => (
      program.status === 'active' && !enrolledIds.has(program.id)
    ));
    const directPrograms = availablePrograms.filter((program) => !Object.keys(program.eligibility_rules || {}).length);
    const hasRulePrograms = availablePrograms.some((program) => Object.keys(program.eligibility_rules || {}).length > 0);
    const enrollForm = directPrograms.length
      ? `<form class="inline-form single" data-form-kind="enrollment" data-beneficiary-id="${escapeHtml(profile.id)}"><div class="form-field"><label for="enroll-program">Enroll in a program</label><select class="form-control" id="enroll-program" name="program_id" required><option value="">Choose a program…</option>${directPrograms.map((program) => `<option value="${escapeHtml(program.id)}">${escapeHtml(program.name)}</option>`).join('')}</select></div><button class="button button-primary" type="submit">Enroll</button></form>${hasRulePrograms ? '<p class="panel-caption">For programs with eligibility rules, run a check in the Eligibility tab first.</p>' : ''}`
      : hasRulePrograms
        ? '<div class="empty-inline">Check eligibility for a rule-based program before enrolling. <button class="text-button" data-action="profile-tab" data-tab="eligibility">Check eligibility →</button></div>'
      : state.programs.length
        ? '<div class="empty-inline">No active next-step programs are available for enrollment.</div>'
        : '<div class="empty-inline">Create a program before enrolling this beneficiary.</div>';
    tabContent = `<section class="panel"><div class="panel-head"><div><h2>Programs & milestones</h2><p class="panel-caption">Update enrollment status and milestone progress.</p></div></div>${enrollForm}${(profile.enrollments || []).length ? profile.enrollments.map(enrollmentCard).join('') : emptyState('No program enrollments', 'Enroll this beneficiary in a program to get started.')}</section>`;
  } else {
    const details = [
      ['Date of birth', profile.date_of_birth ? formatDate(profile.date_of_birth) : '—'],
      ['Mobile number', profile.phone_number],
      ['Email', profile.email],
      ['Location', profile.location],
      ['Address', profile.address],
    ];
    const education = [
      ['Highest qualification', profile.highest_qualification],
      ['School / college', profile.institution_name],
      ['Completion year', profile.completion_year],
      ['Current education status', profile.education_status],
      ['Placement status', profile.placement_status],
    ];
    const facts = (items) => items.map(([label, value]) => `<div class="profile-fact"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || '—')}</strong></div>`).join('');
    tabContent = `<div class="detail-grid">
      <div style="display:grid;gap:16px">
        <section class="panel"><div class="panel-head"><div><h2>Personal details</h2><p class="panel-caption">Contact and identity information</p></div></div><div class="profile-facts">${facts(details)}</div></section>
        <section class="panel"><div class="panel-head"><div><h2>Education details</h2><p class="panel-caption">Background used for program eligibility</p></div></div><div class="profile-facts">${facts(education)}</div></section>
      </div>
      <div style="display:grid;gap:16px">
        <section class="panel"><div class="panel-head"><div><h2>Beneficiary journey</h2><p class="panel-caption">Progress recorded over time</p></div><button class="text-button" data-action="profile-tab" data-tab="journey">Full journey →</button></div>${journeyTimeline((profile.journey || []).slice(-5))}</section>
        <section class="panel"><div class="panel-head"><div><h2>Programs</h2><p class="panel-caption">${(profile.enrollments || []).length} program enrollments</p></div><button class="text-button" data-action="profile-tab" data-tab="programs">View all →</button></div>${(profile.enrollments || []).length ? profile.enrollments.map((item) => `<div class="referral-row"><div class="referral-name">${escapeHtml(item.program_name)}</div>${statusPill(item.status)}</div>`).join('') : '<div class="empty-inline">No enrollments yet.</div>'}</section>
        ${referralsPanel(profile)}
      </div>
    </div>`;
  }
  content.innerHTML = `
    <div class="page-heading"><div><button class="text-button" data-action="back-beneficiaries">← All beneficiaries</button><p class="eyebrow" style="margin-top:13px">BENEFICIARY PROFILE</p><h1>360° Profile</h1></div><div class="heading-actions"><button class="button button-secondary" data-action="edit-beneficiary" data-id="${escapeHtml(profile.id)}">Edit profile</button><button class="button button-danger" data-action="delete-beneficiary" data-id="${escapeHtml(profile.id)}">Delete</button></div></div>
    <section class="profile-header"><span class="profile-avatar">${escapeHtml(initials(profile.full_name))}</span><div><h2 class="profile-name">${escapeHtml(profile.full_name)}</h2><p class="profile-meta">Added ${formatDate(profile.created_at)} · Beneficiary ID ${escapeHtml(profile.id.slice(0, 8).toUpperCase())}</p></div></section>
    ${tabBar}${tabContent}`;
}

async function loadEligibility() {
  try {
    const [people, programs, eligibility] = await Promise.all([
      window.BeneficiaryApi.list(),
      window.ProgramApi.list(),
      window.EligibilityApi.status(),
    ]);
    state.beneficiaries = people;
    state.programs = programs;
    content.innerHTML = `
      ${pageHeading('Eligibility & pathways', 'Review beneficiary journeys and refer people to another program.')}
      <div class="eligibility-banner"><span class="eligibility-icon">!</span><div><strong>${eligibility.automatic_rules_configured ? 'Automatic eligibility is configured' : 'Automatic eligibility is not configured'}</strong><p>${escapeHtml(eligibility.message)} Open a beneficiary 360° profile to run checks, review each requirement, and enroll eligible people.</p></div></div>
      <section class="panel"><div class="panel-head"><div><h2>Beneficiary pathways</h2><p class="panel-caption">Open a profile to review program history and check eligibility.</p></div></div>${beneficiaryTable(people)}</section>`;
  } catch (error) {
    content.innerHTML = `<div class="notice">${escapeHtml(error.message)}. Please try again.</div>`;
  }
}

async function loadReports() {
  try {
    const [dashboard, programs] = await Promise.all([
      window.ReportsApi.dashboard(),
      window.ProgramApi.list(),
    ]);
    state.dashboard = dashboard;
    const rows = (dashboard.program_summary || []).map((program) => {
      const progress = program.beneficiaries ? Math.round((Number(program.completed) / Number(program.beneficiaries)) * 100) : 0;
      return `<tr><td><div class="person-cell"><span class="program-symbol">▦</span>${escapeHtml(program.name)}</div></td><td>${escapeHtml(program.beneficiaries)}</td><td>${escapeHtml(program.active)}</td><td>${escapeHtml(program.completed)}</td><td><div class="program-bar-item" style="grid-template-columns:1fr 30px;gap:8px"><div class="bar-track"><div class="bar-fill" style="width:${progress}%;background:#8d78ba"></div></div><span class="bar-count">${progress}%</span></div></td></tr>`;
    }).join('');
    content.innerHTML = `
      ${pageHeading('Reports & impact', 'A snapshot of program participation and recorded progress.')}
      <div class="report-kpis">
        <div class="report-kpi"><span>Total beneficiaries</span><strong>${escapeHtml(dashboard.beneficiaries)}</strong></div>
        <div class="report-kpi"><span>Active enrollments</span><strong>${escapeHtml(dashboard.active_enrollments)}</strong></div>
        <div class="report-kpi"><span>Completed milestones</span><strong>${escapeHtml(dashboard.completed_milestones)}<span style="font:400 12px 'DM Sans',sans-serif;color:#87928c"> / ${escapeHtml(dashboard.milestones)}</span></strong></div>
      </div>
      <section class="panel"><div class="panel-head"><div><h2>Program journey report</h2><p class="panel-caption">Enrollment and completion counts reflect the data recorded in the system.</p></div></div>
        ${programs.length ? `<div class="table-wrap"><table><thead><tr><th>PROGRAM</th><th>ENROLLED</th><th>ACTIVE</th><th>COMPLETED</th><th>COMPLETION RATE</th></tr></thead><tbody>${rows}</tbody></table></div>` : emptyState('No program data yet', 'Add a program and enroll beneficiaries to see impact reports.')}
        <div class="report-legend"><span><i class="legend-dot"></i>Active enrollment</span><span><i class="legend-dot completed"></i>Completed enrollment</span><span><i class="legend-dot pending"></i>Pending follow-up</span></div>
      </section>`;
  } catch (error) {
    content.innerHTML = `<div class="notice">${escapeHtml(error.message)}. Please try again.</div>`;
  }
}

function openModal(title, formHtml) {
  modalTitle.textContent = title;
  modalContent.innerHTML = formHtml;
  modal.hidden = false;
  const firstInput = modalContent.querySelector('input,textarea,select');
  if (firstInput) firstInput.focus();
}

function closeModal() {
  modal.hidden = true;
  modalContent.innerHTML = '';
}

function beneficiaryForm(profile = null) {
  return `<form data-form-kind="beneficiary" ${profile ? `data-id="${escapeHtml(profile.id)}"` : ''}>
    ${profile?.age !== null && profile?.age !== undefined && !profile?.date_of_birth ? `<input type="hidden" name="age" value="${escapeHtml(profile.age)}">` : ''}
    <h3 class="form-section-title">Personal details</h3>
    <div class="form-grid">
      <div class="form-field"><label for="beneficiary-name">Full name *</label><input class="form-control" id="beneficiary-name" name="full_name" maxlength="200" value="${escapeHtml(profile?.full_name || '')}" placeholder="Enter beneficiary name" required></div>
      <div class="form-field"><label for="beneficiary-dob">Date of birth *</label><input class="form-control" id="beneficiary-dob" type="date" name="date_of_birth" value="${escapeHtml(profile?.date_of_birth || '')}" ${profile ? '' : 'required'}></div>
      <div class="form-field"><label for="beneficiary-phone">Mobile number *</label><input class="form-control" id="beneficiary-phone" type="tel" name="phone_number" maxlength="40" value="${escapeHtml(profile?.phone_number || '')}" ${profile ? '' : 'required'}></div>
      <div class="form-field"><label for="beneficiary-email">Email</label><input class="form-control" id="beneficiary-email" type="email" name="email" maxlength="254" value="${escapeHtml(profile?.email || '')}"></div>
      <div class="form-field"><label for="beneficiary-location">Location *</label><input class="form-control" id="beneficiary-location" name="location" maxlength="200" value="${escapeHtml(profile?.location || '')}" ${profile ? '' : 'required'}></div>
      <div class="form-field"><label for="beneficiary-address">Address</label><input class="form-control" id="beneficiary-address" name="address" maxlength="500" value="${escapeHtml(profile?.address || '')}"></div>
    </div>
    <h3 class="form-section-title">Education details</h3>
    <div class="form-grid">
      <div class="form-field"><label for="beneficiary-qualification">Highest qualification</label><input class="form-control" id="beneficiary-qualification" name="highest_qualification" maxlength="150" value="${escapeHtml(profile?.highest_qualification || '')}" placeholder="e.g. Class 12"></div>
      <div class="form-field"><label for="beneficiary-institution">School / college name</label><input class="form-control" id="beneficiary-institution" name="institution_name" maxlength="200" value="${escapeHtml(profile?.institution_name || '')}"></div>
      <div class="form-field"><label for="beneficiary-year">Completion year</label><input class="form-control" id="beneficiary-year" type="number" name="completion_year" min="1900" max="${new Date().getFullYear()}" value="${escapeHtml(profile?.completion_year || '')}"></div>
      <div class="form-field"><label for="beneficiary-education-status">Current education status</label><input class="form-control" id="beneficiary-education-status" name="education_status" maxlength="100" value="${escapeHtml(profile?.education_status || '')}" placeholder="e.g. Class 12 completed"></div>
      <div class="form-field"><label for="beneficiary-placement">Placement status</label><select class="form-control" id="beneficiary-placement" name="placement_status"><option value="">Not specified</option>${['not_placed', 'placed', 'seeking'].map((status) => `<option value="${status}" ${profile?.placement_status === status ? 'selected' : ''}>${escapeHtml(formatStatus(status))}</option>`).join('')}</select></div>
    </div>
    ${!profile && state.programs.length ? `<h3 class="form-section-title">Initial program enrollment</h3><div class="form-grid">
      <div class="form-field"><label for="initial-program">Program</label><select class="form-control" id="initial-program" name="initial_program_id"><option value="">Register without a program</option>${state.programs.filter((program) => program.status === 'active').map((program) => `<option value="${escapeHtml(program.id)}">${escapeHtml(program.name)}</option>`).join('')}</select></div>
      <div class="form-field"><label for="initial-enrollment-date">Enrollment date</label><input class="form-control" id="initial-enrollment-date" type="date" name="initial_enrollment_date"></div>
    </div>` : ''}
    <div class="form-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">${profile ? 'Save changes' : 'Add beneficiary'}</button></div>
  </form>`;
}

function programForm(program = null) {
  const rules = program?.eligibility_rules || {};
  const previousPrograms = state.programs.filter((item) => item.id !== program?.id);
  return `<form data-form-kind="program" ${program ? `data-id="${escapeHtml(program.id)}"` : ''}>
    <h3 class="form-section-title">Program details</h3>
    <div class="form-grid">
      <div class="form-field"><label for="program-name">Program name *</label><input class="form-control" id="program-name" name="name" maxlength="200" value="${escapeHtml(program?.name || '')}" placeholder="e.g. School Adoption" required></div>
      <div class="form-field"><label for="program-code">Program code *</label><input class="form-control" id="program-code" name="program_code" maxlength="100" value="${escapeHtml(program?.program_code || '')}" required></div>
      <div class="form-field"><label for="program-start">Start date *</label><input class="form-control" id="program-start" type="date" name="start_date" value="${escapeHtml(program?.start_date || '')}" required></div>
      <div class="form-field"><label for="program-end">End date</label><input class="form-control" id="program-end" type="date" name="end_date" value="${escapeHtml(program?.end_date || '')}"></div>
      <div class="form-field"><label for="program-status">Status *</label><select class="form-control" id="program-status" name="status"><option value="active" ${!program || program.status === 'active' ? 'selected' : ''}>Active</option><option value="inactive" ${program?.status === 'inactive' ? 'selected' : ''}>Inactive</option><option value="closed" ${program?.status === 'closed' ? 'selected' : ''}>Closed</option></select></div>
      <div class="form-field"><label for="program-location">Location</label><input class="form-control" id="program-location" name="location" maxlength="200" value="${escapeHtml(program?.location || '')}"></div>
      <div class="form-field"><label for="program-capacity">Capacity</label><input class="form-control" id="program-capacity" type="number" name="capacity" min="0" value="${escapeHtml(program?.capacity ?? '')}"></div>
      <div class="form-field"><label for="program-coordinator">Program coordinator</label><input class="form-control" id="program-coordinator" name="coordinator" maxlength="200" value="${escapeHtml(program?.coordinator || '')}"></div>
      <div class="form-field full-width"><label for="program-description">Description</label><textarea class="form-control" id="program-description" name="description" maxlength="2000" placeholder="What does this program offer?">${escapeHtml(program?.description || '')}</textarea></div>
    </div>
    <h3 class="form-section-title">Eligibility rules <span>Leave a field blank to skip that requirement.</span></h3>
    <div class="form-grid">
      <div class="form-field"><label for="program-min-age">Minimum age</label><input class="form-control" id="program-min-age" type="number" name="minimum_age" min="0" max="150" value="${escapeHtml(rules.minimum_age ?? '')}"></div>
      <div class="form-field"><label for="program-max-age">Maximum age</label><input class="form-control" id="program-max-age" type="number" name="maximum_age" min="0" max="150" value="${escapeHtml(rules.maximum_age ?? '')}"></div>
      <div class="form-field"><label for="program-previous">Previous program required</label><select class="form-control" id="program-previous" name="previous_program_id"><option value="">No prior-program requirement</option>${previousPrograms.map((item) => `<option value="${escapeHtml(item.id)}" ${rules.previous_program_id === item.id ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}</select></div>
      <div class="form-field"><label for="program-previous-status">Previous program status</label><select class="form-control" id="program-previous-status" name="previous_program_status"><option value="">Completed (default)</option>${['completed', 'active', 'exited'].map((status) => `<option value="${status}" ${rules.previous_program_status === status ? 'selected' : ''}>${escapeHtml(formatStatus(status))}</option>`).join('')}</select></div>
      <div class="form-field"><label for="program-education">Required education</label><input class="form-control" id="program-education" name="required_education" maxlength="100" value="${escapeHtml(rules.required_education || '')}" placeholder="e.g. Class 12 completed"></div>
      <div class="form-field"><label for="program-placement">Required placement status</label><select class="form-control" id="program-placement" name="placement_status"><option value="">No placement requirement</option>${['not_placed', 'placed', 'seeking'].map((status) => `<option value="${status}" ${rules.placement_status === status ? 'selected' : ''}>${escapeHtml(formatStatus(status))}</option>`).join('')}</select></div>
    </div>
    <div class="form-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">${program ? 'Save changes' : 'Add program'}</button></div>
  </form>`;
}

async function performAction(action, button) {
  const id = button.dataset.id;
  switch (action) {
    case 'new-beneficiary':
      if (!state.programs.length) state.programs = await window.ProgramApi.list();
      openModal('Add beneficiary', beneficiaryForm());
      break;
    case 'edit-beneficiary':
      openModal('Edit beneficiary', beneficiaryForm(state.profile));
      break;
    case 'new-program':
      openModal('Add program', programForm());
      break;
    case 'edit-program': {
      if (!state.programs.length) state.programs = await window.ProgramApi.list();
      const program = state.programs.find((item) => item.id === id) || await window.ProgramApi.get(id);
      openModal('Edit program', programForm(program));
      break;
    }
    case 'open-profile':
      await openProfile(id);
      break;
    case 'back-beneficiaries':
      navigate('beneficiaries');
      break;
    case 'back-programs':
      navigate('programs');
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'profile-tab':
      state.profileTab = button.dataset.tab;
      renderProfile();
      break;
    case 'enroll-assessed':
      if (!state.currentAssessment?.eligible) {
        throw new Error('Run a passing eligibility check before enrolling.');
      }
      await window.BeneficiaryApi.enroll(state.profile.id, state.currentAssessment.program_id);
      state.currentAssessment = null;
      state.profileTab = 'programs';
      await reloadProfile();
      showToast('Beneficiary enrolled.');
      break;
    case 'add-milestone':
      openModal('Add milestone', `<form data-form-kind="milestone" data-enrollment-id="${escapeHtml(id)}">
        <div class="form-field"><label for="milestone-title">Milestone</label><input class="form-control" id="milestone-title" name="title" maxlength="200" placeholder="e.g. Completed foundational training" required></div>
        <div class="form-field"><label for="milestone-description">Notes (optional)</label><textarea class="form-control" id="milestone-description" name="description" maxlength="2000" placeholder="Add a short note"></textarea></div>
        <label class="form-field" style="display:flex;grid-template-columns:auto 1fr;align-items:center;margin-top:12px"><span><input type="checkbox" name="completed"> Mark as completed</span></label>
        <div class="form-actions"><button type="button" class="button button-secondary" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save milestone</button></div>
      </form>`);
      break;
    case 'toggle-milestone':
      await window.BeneficiaryApi.updateMilestone(id, { completed: button.dataset.completed !== 'true' });
      await reloadProfile();
      showToast('Milestone updated.');
      break;
    case 'delete-milestone':
      if (window.confirm('Delete this milestone? This cannot be undone.')) {
        await window.BeneficiaryApi.removeMilestone(id);
        await reloadProfile();
        showToast('Milestone deleted.');
      }
      break;
    case 'delete-enrollment':
      if (window.confirm('Remove this enrollment and its milestones? This cannot be undone.')) {
        await window.BeneficiaryApi.removeEnrollment(id);
        await reloadProfile();
        showToast('Enrollment removed.');
      }
      break;
    case 'referral-status':
      await window.BeneficiaryApi.updateReferral(id, button.dataset.status);
      await reloadProfile();
      showToast(`Referral ${button.dataset.status}.`);
      break;
    case 'delete-program':
      if (window.confirm('Delete this program? Programs with enrollments or referrals cannot be deleted.')) {
        await window.ProgramApi.remove(id);
        await loadPrograms();
        showToast('Program deleted.');
      }
      break;
    case 'view-program-beneficiaries': {
      await loadProgramBeneficiaries(id);
      break;
    }
    case 'delete-beneficiary':
      if (window.confirm(`Delete ${state.profile?.full_name || 'this beneficiary'} and their journey records? This cannot be undone.`)) {
        await window.BeneficiaryApi.remove(id);
        state.profile = null;
        navigate('beneficiaries');
        showToast('Beneficiary deleted.');
      }
      break;
    default:
      break;
  }
}

async function reloadProfile() {
  if (state.profile) {
    state.profile = await window.BeneficiaryApi.get(state.profile.id);
    renderProfile();
  }
}

async function handleSubmit(form) {
  const kind = form.dataset.formKind;
  const values = Object.fromEntries(new FormData(form).entries());
  if (kind === 'beneficiary') {
    const id = form.dataset.id;
    const result = id
      ? await window.BeneficiaryApi.update(id, values)
      : await window.BeneficiaryApi.create(values);
    closeModal();
    showToast(id ? 'Beneficiary profile updated.' : 'Beneficiary added.');
    if (id) await openProfile(id);
    else await openProfile(result.id);
  } else if (kind === 'program') {
    const id = form.dataset.id;
    const eligibilityRules = {};
    for (const field of ['minimum_age', 'maximum_age']) {
      if (values[field] !== '') eligibilityRules[field] = Number(values[field]);
      delete values[field];
    }
    for (const field of [
      'previous_program_id',
      'previous_program_status',
      'required_education',
      'placement_status',
    ]) {
      if (values[field]) eligibilityRules[field] = values[field];
      delete values[field];
    }
    values.eligibility_rules = eligibilityRules;
    if (id) await window.ProgramApi.update(id, values);
    else await window.ProgramApi.create(values);
    closeModal();
    showToast(id ? 'Program updated.' : 'Program added.');
    await loadPrograms();
  } else if (kind === 'milestone') {
    const completed = new FormData(form).has('completed');
    await window.BeneficiaryApi.addMilestone(form.dataset.enrollmentId, {
      title: values.title,
      description: values.description || '',
      completed,
    });
    closeModal();
    await reloadProfile();
    showToast('Milestone added.');
  } else if (kind === 'enrollment') {
    await window.BeneficiaryApi.enroll(form.dataset.beneficiaryId, values.program_id);
    state.currentAssessment = null;
    await reloadProfile();
    showToast('Beneficiary enrolled.');
  } else if (kind === 'eligibility') {
    state.currentAssessment = await window.BeneficiaryApi.checkEligibility(
      form.dataset.beneficiaryId,
      values.program_id,
    );
    await reloadProfile();
    showToast(state.currentAssessment.eligible ? 'Beneficiary meets the program requirements.' : 'Eligibility check completed; requirements are not met.');
  } else if (kind === 'referral') {
    const body = {
      target_program_id: values.target_program_id,
      notes: values.notes || '',
    };
    if (values.from_enrollment_id) body.from_enrollment_id = values.from_enrollment_id;
    await window.BeneficiaryApi.createReferral(form.dataset.beneficiaryId, body);
    await reloadProfile();
    showToast('Referral created.');
  }
}

document.addEventListener('click', async (event) => {
  const pageButton = event.target.closest('[data-page]');
  if (pageButton) {
    event.preventDefault();
    navigate(pageButton.dataset.page);
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  try {
    await performAction(actionButton.dataset.action, actionButton);
  } catch (error) {
    showError(error);
  }
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-form-kind]');
  if (!form) return;
  event.preventDefault();
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  try {
    await handleSubmit(form);
  } catch (error) {
    showError(error);
    if (submitButton) submitButton.disabled = false;
  }
});

document.addEventListener('change', async (event) => {
  if (event.target.matches('.enrollment-status')) {
    try {
      await window.BeneficiaryApi.updateEnrollment(event.target.dataset.id, event.target.value);
      state.currentAssessment = null;
      await reloadProfile();
      showToast('Enrollment status updated.');
    } catch (error) {
      showError(error);
    }
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id !== 'beneficiary-search') return;
  state.search = event.target.value.trim();
  window.clearTimeout(state.searchTimer);
  state.searchTimer = window.setTimeout(() => loadBeneficiaries(), 220);
});

modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.hidden) closeModal();
});

document.getElementById('menu-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

navigate('dashboard');
