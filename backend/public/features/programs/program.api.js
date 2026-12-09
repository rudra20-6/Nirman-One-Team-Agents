window.ProgramApi = {
  list() {
    return window.apiRequest('/programs');
  },
  get(id) {
    return window.apiRequest(`/programs/${encodeURIComponent(id)}`);
  },
  create(values) {
    return window.apiRequest('/programs', { method: 'POST', body: values });
  },
  update(id, values) {
    return window.apiRequest(`/programs/${encodeURIComponent(id)}`, { method: 'PUT', body: values });
  },
  remove(id) {
    return window.apiRequest(`/programs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  beneficiaries(id) {
    return window.apiRequest(`/programs/${encodeURIComponent(id)}/beneficiaries`);
  },
};
