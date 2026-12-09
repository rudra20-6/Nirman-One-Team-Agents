window.BeneficiaryApi = {
  list(search = '') {
    const query = search ? `?q=${encodeURIComponent(search)}` : '';
    return window.apiRequest(`/beneficiaries${query}`);
  },
  get(id) {
    return window.apiRequest(`/beneficiaries/${encodeURIComponent(id)}`);
  },
  create(values) {
    return window.apiRequest('/beneficiaries', { method: 'POST', body: values });
  },
  update(id, values) {
    return window.apiRequest(`/beneficiaries/${encodeURIComponent(id)}`, { method: 'PUT', body: values });
  },
  remove(id) {
    return window.apiRequest(`/beneficiaries/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  enroll(beneficiaryId, programId) {
    return window.apiRequest(`/beneficiaries/${encodeURIComponent(beneficiaryId)}/enrollments`, {
      method: 'POST',
      body: { program_id: programId },
    });
  },
  checkEligibility(beneficiaryId, programId) {
    return window.apiRequest(`/beneficiaries/${encodeURIComponent(beneficiaryId)}/check-eligibility`, {
      method: 'POST',
      body: { program_id: programId },
    });
  },
  createReferral(beneficiaryId, values) {
    return window.apiRequest(`/beneficiaries/${encodeURIComponent(beneficiaryId)}/referrals`, {
      method: 'POST',
      body: values,
    });
  },
  updateEnrollment(id, status) {
    return window.apiRequest(`/enrollments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },
  removeEnrollment(id) {
    return window.apiRequest(`/enrollments/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  addMilestone(enrollmentId, values) {
    return window.apiRequest(`/enrollments/${encodeURIComponent(enrollmentId)}/milestones`, {
      method: 'POST',
      body: values,
    });
  },
  updateMilestone(id, values) {
    return window.apiRequest(`/milestones/${encodeURIComponent(id)}`, { method: 'PATCH', body: values });
  },
  removeMilestone(id) {
    return window.apiRequest(`/milestones/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  updateReferral(id, status) {
    return window.apiRequest(`/referrals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status },
    });
  },
};
