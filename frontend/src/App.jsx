import { useEffect, useState } from 'react'
import './App.css'
import DemandCapacityMap from './components/DemandCapacityMap'

const Icon = ({ name, size = 20 }) => {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    wallet: <><path d="M20 7V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v10a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V6" /><path d="M16 13h4" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m7 16 4-5 4 3 5-7" /></>,
    document: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h6" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06-1.42 1.42-.06-.06A1.65 1.65 0 0 0 16.5 18a1.65 1.65 0 0 0-1 1.51V21h-2v-.09A1.65 1.65 0 0 0 12 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06-1.42-1.42.06-.06A1.65 1.65 0 0 0 9 16.5a1.65 1.65 0 0 0-1.51-1H7v-2h.09A1.65 1.65 0 0 0 8.6 12a1.65 1.65 0 0 0-.33-1.82l-.06-.06 1.42-1.42.06.06A1.65 1.65 0 0 0 11.5 9a1.65 1.65 0 0 0 1-1.51V7h2v.09A1.65 1.65 0 0 0 16 8.6a1.65 1.65 0 0 0 1.82-.33l.06-.06 1.42 1.42-.06.06A1.65 1.65 0 0 0 19 11.5a1.65 1.65 0 0 0 1.51 1H21v2h-.09A1.65 1.65 0 0 0 19.4 15z" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    map: <><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" /></>,
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

const api = async (path, options = {}) => {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error || `Request failed (${response.status})`)
  }
  return response.status === 204 ? null : response.json()
}

const initials = (name) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const formatDate = (value) => value
  ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))
  : '—'
const formatStatus = (status) => ({
  active: 'Current',
  eligible: 'Eligible',
  not_eligible: 'Not eligible',
}[status] || status.replace(/^\w/, (letter) => letter.toUpperCase()))
const localDateKey = (value) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const getProgramAvailability = (program) => {
  if (program.status !== 'active') return program.status
  const today = localDateKey(new Date())
  if (program.start_date && localDateKey(program.start_date) > today) return 'upcoming'
  if (program.end_date && localDateKey(program.end_date) < today) return 'ended'
  return 'open'
}
const getProgramAvailabilityMessage = (program) => {
  const availability = getProgramAvailability(program)
  if (availability === 'ended') return `${program.name} ended on ${formatDate(program.end_date)}. Update its end date before enrolling.`
  if (availability === 'upcoming') return `${program.name} starts on ${formatDate(program.start_date)} and is not open for enrollment yet.`
  return `${program.name} is ${availability} and is not open for enrollment.`
}
const getProgramStatusLabel = (program) => {
  const status = getProgramAvailability(program)
  return (status === 'open' ? program.status : status).replace(/^\w/, (letter) => letter.toUpperCase())
}
const getProgramStatusClass = (program) => {
  const status = getProgramAvailability(program)
  return status === 'open' ? program.status : status
}

const currentDate = new Date().toISOString().slice(0, 10)
const currentYear = Number(currentDate.slice(0, 4))
const placementStatusOptions = [
  { value: 'not_placed', label: 'Not placed' },
  { value: 'seeking_employment', label: 'Seeking employment' },
  { value: 'placed', label: 'Placed' },
  { value: 'successfully_placed', label: 'Successfully placed' },
  { value: 'employed', label: 'Employed' },
  { value: 'hired', label: 'Hired' },
]
const eligibilityRuleLabels = {
  minimum_age: 'Minimum age',
  maximum_age: 'Maximum age',
  minimum_completion_year: 'Passout year from',
  maximum_completion_year: 'Passout year to',
  required_education: 'Required education',
  previous_program_id: 'Previous program',
  previous_program_status: 'Previous program status',
  placement_status: 'Placement status',
  eligible_locations: 'Eligible localities',
  required_documents: 'Required documents',
}

const emptyBeneficiaryForm = {
  full_name: '',
  date_of_birth: '',
  age: '',
  gender: '',
  phone_number: '',
  email: '',
  location: '',
  address: '',
  highest_qualification: '',
  institution_name: '',
  completion_year: '',
  education_status: '',
  placement_status: '',
  uploaded_documents: [],
  initial_program_id: '',
  initial_enrollment_date: '',
}

function App() {
  const [active, setActive] = useState('Dashboard')
  const [showModal, setShowModal] = useState(false)
  const [showProgramModal, setShowProgramModal] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [programFilter, setProgramFilter] = useState('')
  const [beneficiaries, setBeneficiaries] = useState([])
  const [programs, setPrograms] = useState([])
  const [dashboardMetrics, setDashboardMetrics] = useState(null)
  const [selected, setSelected] = useState(null)
  const [journey, setJourney] = useState([])
  const [profileTab, setProfileTab] = useState('Overview')
  const [enrollmentProgramId, setEnrollmentProgramId] = useState('')
  const [enrollmentError, setEnrollmentError] = useState('')
  const [showEditProfile, setShowEditProfile] = useState(false)
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    date_of_birth: '',
    age: '',
    gender: '',
    phone_number: '',
    email: '',
    location: '',
    address: '',
    highest_qualification: '',
    institution_name: '',
    completion_year: '',
    education_status: '',
    placement_status: '',
    uploaded_documents: [],
  })
  const [showEligibilityModal, setShowEligibilityModal] = useState(false)
  const [eligibilityForm, setEligibilityForm] = useState({ program_id: '', status: '', notes: '', reviewer_name: '' })
  const [eligibilityApplications, setEligibilityApplications] = useState([])
  const [showEligibilityCheckModal, setShowEligibilityCheckModal] = useState(false)
  const [eligibilityCheckForm, setEligibilityCheckForm] = useState({ beneficiary_id: '', program_id: '' })
  const [selectedEligibilityApplication, setSelectedEligibilityApplication] = useState(null)
  const [applicationReviewForm, setApplicationReviewForm] = useState({ status: '', notes: '', reviewer_name: '' })
  const [eligibilityNote, setEligibilityNote] = useState('')
  const [selectedProgram, setSelectedProgram] = useState(null)
  const [programDetails, setProgramDetails] = useState(null)
  const [editingProgramDates, setEditingProgramDates] = useState(false)
  const [programDateForm, setProgramDateForm] = useState({ start_date: '', end_date: '' })
  const [programDateError, setProgramDateError] = useState('')
  const [savingProgramDates, setSavingProgramDates] = useState(false)
  const [reportData, setReportData] = useState(null)
  const [reportMonths, setReportMonths] = useState(12)
  const [reportsLoading, setReportsLoading] = useState(false)
  const [error, setError] = useState('')
  const [deletingProgramId, setDeletingProgramId] = useState(null)
  const [beneficiaryForm, setBeneficiaryForm] = useState({ ...emptyBeneficiaryForm })
  const [programName, setProgramName] = useState('')
  const [programCode, setProgramCode] = useState('')
  const [programStartDate, setProgramStartDate] = useState('')
  const [programEndDate, setProgramEndDate] = useState('')
  const [programStatus, setProgramStatus] = useState('active')
  const [programDescription, setProgramDescription] = useState('')
  const [programRequiredDocuments, setProgramRequiredDocuments] = useState('')
  const [programEligibleLocations, setProgramEligibleLocations] = useState('')
  const [programMinimumAge, setProgramMinimumAge] = useState('')
  const [programMaximumAge, setProgramMaximumAge] = useState('')
  const [programRequiredEducation, setProgramRequiredEducation] = useState('')
  const [programMinimumCompletionYear, setProgramMinimumCompletionYear] = useState('')
  const [programMaximumCompletionYear, setProgramMaximumCompletionYear] = useState('')

  const loadDashboard = async () => {
    try {
      setError('')
      const [beneficiaryRows, programRows, metrics] = await Promise.all([
        api('/beneficiaries'),
        api('/programs'),
        api('/dashboard/summary'),
      ])
      setBeneficiaries(beneficiaryRows)
      setPrograms(programRows)
      setDashboardMetrics(metrics)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const loadEligibilityApplications = async () => {
    try {
      setError('')
      setEligibilityApplications(await api('/eligibility/applications'))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const loadReports = async (months = reportMonths) => {
    try {
      setError('')
      setReportsLoading(true)
      setReportData(await api(`/reports/impact?months=${months}`))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setReportsLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const openProfile = async (beneficiary) => {
    try {
      setError('')
      setEnrollmentError('')
      const profile = await api(`/beneficiaries/${beneficiary.id}`)
      setSelected(profile)
      setJourney(profile.journey || [])
      setProfileTab('Overview')
      setEligibilityNote('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const enrollInProgram = async (programToEnrollId) => {
    if (!selected || !programToEnrollId) return
    setEnrollmentError('')
    const program = programs.find((item) => item.id === programToEnrollId)
    if (program && getProgramAvailability(program) !== 'open') {
      setEnrollmentError(getProgramAvailabilityMessage(program))
      return
    }
    if (selected.eligibility_reviews?.find((review) => review.program_id === programToEnrollId)?.status === 'not_eligible') {
      setEnrollmentError('This beneficiary was marked not eligible by a reviewer.')
      return
    }
    try {
      setError('')
      await api(`/beneficiaries/${selected.id}/enrollments`, {
        method: 'POST',
        body: JSON.stringify({ program_id: programToEnrollId }),
      })
      const profile = await api(`/beneficiaries/${selected.id}`)
      setSelected(profile)
      setJourney(profile.journey || [])
      setEnrollmentProgramId('')
      setEnrollmentError('')
      await loadDashboard()
    } catch (requestError) {
      setEnrollmentError(requestError.message)
    }
  }

  const reviewEligibility = (program) => {
    if (!selected || !program) return
    const savedReview = selected.eligibility_reviews?.find((review) => review.program_id === program.id)
    setError('')
    setEnrollmentError('')
    setEligibilityForm({
      program_id: program.id,
      status: savedReview?.status || '',
      notes: savedReview?.notes || '',
      reviewer_name: savedReview?.reviewer_name || '',
    })
    setEligibilityNote('')
    setShowEligibilityModal(true)
  }

  const saveEligibilityReview = async (event) => {
    event.preventDefault()
    if (!selected) return
    try {
      setError('')
      await api(`/beneficiaries/${selected.id}/eligibility`, {
        method: 'PUT',
        body: JSON.stringify(eligibilityForm),
      })
      const profile = await api(`/beneficiaries/${selected.id}`)
      setSelected(profile)
      setJourney(profile.journey || [])
      setShowEligibilityModal(false)
      await loadEligibilityApplications()
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const saveBeneficiaryProfile = async (event) => {
    event.preventDefault()
    if (!selected) return
    try {
      setError('')
      await api(`/beneficiaries/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...profileForm,
          age: profileForm.age === '' ? null : Number(profileForm.age),
          completion_year: profileForm.completion_year === '' ? null : Number(profileForm.completion_year),
        }),
      })
      const profile = await api(`/beneficiaries/${selected.id}`)
      setSelected(profile)
      setJourney(profile.journey || [])
      setShowEditProfile(false)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const updateEnrollment = async (event, enrollmentId) => {
    event.preventDefault()
    if (!selected) return
    const formData = new FormData(event.currentTarget)
    try {
      setError('')
      await api(`/enrollments/${enrollmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: formData.get('status'),
        }),
      })
      const profile = await api(`/beneficiaries/${selected.id}`)
      setSelected(profile)
      setJourney(profile.journey || [])
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const showProgramBeneficiaries = async (program) => {
    try {
      setError('')
      const enrolled = await api(`/programs/${program.id}/beneficiaries`)
      setSelectedProgram({ ...program, beneficiaries: enrolled })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const showProgramDetails = async (program) => {
    try {
      setError('')
      const details = await api(`/programs/${encodeURIComponent(program.id)}`)
      setProgramDetails({ ...details, beneficiary_count: program.beneficiary_count })
      setEditingProgramDates(false)
      setProgramDateError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const editProgramDates = () => {
    setProgramDateForm({
      start_date: localDateKey(programDetails.start_date) || '',
      end_date: localDateKey(programDetails.end_date) || '',
    })
    setProgramDateError('')
    setEditingProgramDates(true)
  }

  const saveProgramDates = async (event) => {
    event.preventDefault()
    if (!programDetails) return
    try {
      setProgramDateError('')
      setSavingProgramDates(true)
      const updatedProgram = await api(`/programs/${encodeURIComponent(programDetails.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          start_date: programDateForm.start_date,
          end_date: programDateForm.end_date || null,
        }),
      })
      setProgramDetails((current) => ({ ...current, ...updatedProgram }))
      setPrograms((current) => current.map((program) => (
        program.id === updatedProgram.id ? { ...program, ...updatedProgram } : program
      )))
      setEditingProgramDates(false)
      await loadDashboard()
    } catch (requestError) {
      setProgramDateError(requestError.message)
    } finally {
      setSavingProgramDates(false)
    }
  }

  const createBeneficiary = async (event) => {
    event.preventDefault()
    try {
      setError('')
      await api('/beneficiaries', {
        method: 'POST',
        body: JSON.stringify({
          ...beneficiaryForm,
          age: beneficiaryForm.age === '' ? null : Number(beneficiaryForm.age),
          completion_year: beneficiaryForm.completion_year === '' ? null : Number(beneficiaryForm.completion_year),
          initial_program_id: beneficiaryForm.initial_program_id || null,
          initial_enrollment_date: beneficiaryForm.initial_enrollment_date || null,
        }),
      })
      setShowModal(false)
      setBeneficiaryForm({ ...emptyBeneficiaryForm })
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const createProgram = async (event) => {
    event.preventDefault()
    try {
      setError('')
      const requiredDocuments = programRequiredDocuments.split(',').map((document) => document.trim()).filter(Boolean)
      const eligibleLocations = programEligibleLocations.split(',').map((location) => location.trim()).filter(Boolean)
      const eligibilityRules = {}
      if (programMinimumAge !== '') eligibilityRules.minimum_age = Number(programMinimumAge)
      if (programMaximumAge !== '') eligibilityRules.maximum_age = Number(programMaximumAge)
      if (programRequiredEducation.trim()) eligibilityRules.required_education = programRequiredEducation.trim()
      if (programMinimumCompletionYear !== '') eligibilityRules.minimum_completion_year = Number(programMinimumCompletionYear)
      if (programMaximumCompletionYear !== '') eligibilityRules.maximum_completion_year = Number(programMaximumCompletionYear)
      if (requiredDocuments.length > 0) eligibilityRules.required_documents = requiredDocuments
      if (eligibleLocations.length > 0) eligibilityRules.eligible_locations = eligibleLocations
      await api('/programs', {
        method: 'POST',
        body: JSON.stringify({
          name: programName,
          program_code: programCode.trim(),
          start_date: programStartDate,
          end_date: programEndDate || null,
          status: programStatus,
          description: programDescription,
          eligibility_rules: eligibilityRules,
        }),
      })
      setShowProgramModal(false)
      setProgramName('')
      setProgramCode('')
      setProgramStartDate('')
      setProgramEndDate('')
      setProgramStatus('active')
      setProgramDescription('')
      setProgramRequiredDocuments('')
      setProgramEligibleLocations('')
      setProgramMinimumAge('')
      setProgramMaximumAge('')
      setProgramRequiredEducation('')
      setProgramMinimumCompletionYear('')
      setProgramMaximumCompletionYear('')
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const deleteBeneficiary = async () => {
    if (!selected) return
    if (!window.confirm(`Delete ${selected.full_name}?`)) return
    try {
      await api(`/beneficiaries/${selected.id}`, { method: 'DELETE' })
      setSelected(null)
      setJourney([])
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const deleteProgram = async (program) => {
    if (program.beneficiary_count > 0) {
      setError('Unenroll beneficiaries before deleting this program.')
      return
    }
    if (!window.confirm(`Delete "${program.name}"? This cannot be undone. Programs referenced by a referral cannot be deleted.`)) return
    try {
      setError('')
      setDeletingProgramId(program.id)
      await api(`/programs/${program.id}`, { method: 'DELETE' })
      setPrograms((current) => current.filter((item) => item.id !== program.id))
      if (selectedProgram?.id === program.id) setSelectedProgram(null)
      if (programDetails?.id === program.id) setProgramDetails(null)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setDeletingProgramId(null)
    }
  }

  const runEligibilityCheck = async (event) => {
    event.preventDefault()
    try {
      setError('')
      await api(`/beneficiaries/${eligibilityCheckForm.beneficiary_id}/check-eligibility`, {
        method: 'POST',
        body: JSON.stringify({ program_id: eligibilityCheckForm.program_id }),
      })
      setShowEligibilityCheckModal(false)
      setEligibilityCheckForm({ beneficiary_id: '', program_id: '' })
      await loadEligibilityApplications()
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const openEligibilityApplication = (application) => {
    setError('')
    setSelectedEligibilityApplication(application)
    setApplicationReviewForm({
      status: application.status === 'pending' ? '' : application.status,
      notes: application.review_notes || '',
      reviewer_name: application.reviewer_name || '',
    })
  }

  const saveApplicationReview = async (event) => {
    event.preventDefault()
    if (!selectedEligibilityApplication) return
    try {
      setError('')
      await api(`/beneficiaries/${selectedEligibilityApplication.beneficiary_id}/eligibility`, {
        method: 'PUT',
        body: JSON.stringify({
          ...applicationReviewForm,
          program_id: selectedEligibilityApplication.program_id,
        }),
      })
      const applications = await api('/eligibility/applications')
      setEligibilityApplications(applications)
      const updated = applications.find((application) => (
        application.beneficiary_id === selectedEligibilityApplication.beneficiary_id
        && application.program_id === selectedEligibilityApplication.program_id
      ))
      if (updated) openEligibilityApplication(updated)
      await loadDashboard()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const editBeneficiaryProfile = () => {
    if (!selected) return
    setProfileForm({
      full_name: selected.full_name || '',
      date_of_birth: selected.date_of_birth ? String(selected.date_of_birth).slice(0, 10) : '',
      age: selected.age ?? '',
      gender: selected.gender || '',
      phone_number: selected.phone_number || '',
      email: selected.email || '',
      location: selected.location || '',
      address: selected.address || '',
      highest_qualification: selected.highest_qualification || '',
      institution_name: selected.institution_name || '',
      completion_year: selected.completion_year ?? '',
      education_status: selected.education_status || '',
      placement_status: selected.placement_status || '',
      uploaded_documents: selected.uploaded_documents || [],
    })
    setShowEditProfile(true)
  }

  const nav = [
    ['Dashboard', 'grid'],
    ['Beneficiaries', 'users'],
    ['Programs', 'wallet'],
    ['Eligibility', 'chart'],
    ['Demand Map', 'map'],
    ['Reports', 'document'],
  ]

  const normalizedSearch = search.toLowerCase()
  const filtered = beneficiaries.filter((item) =>
    item.full_name.toLowerCase().includes(normalizedSearch)
    && (!programFilter || item.current_program?.split(', ').includes(programFilter))
    && (!statusFilter || item.journey_status === statusFilter)
    && (!locationFilter || item.location === locationFilter)
  )
  const locations = [...new Set(beneficiaries.map((item) => item.location).filter(Boolean))].sort()
  const availablePrograms = selected
    ? programs.filter((program) => !selected.enrollments?.some((enrollment) => enrollment.program_id === program.id))
    : []
  const enrollablePrograms = availablePrograms.filter((program) => getProgramAvailability(program) === 'open')
  const blockedProgram = availablePrograms.find((program) => (
    selected.eligibility_reviews?.some((review) => review.program_id === program.id && review.status === 'eligible')
    && getProgramAvailability(program) !== 'open'
  )) || availablePrograms.find((program) => getProgramAvailability(program) !== 'open')
  const nextProgram = enrollablePrograms.find((program) =>
    selected.eligibility_reviews?.some((review) => review.program_id === program.id && review.status === 'eligible')
  ) || enrollablePrograms.find((program) =>
    !selected.eligibility_reviews?.some((review) => review.program_id === program.id && review.status === 'not_eligible')
  ) || enrollablePrograms[0]
  const nextProgramReview = nextProgram
    ? selected?.eligibility_reviews?.find((review) => review.program_id === nextProgram.id)
    : null
  const eligibleProgramCount = selected?.eligibility_reviews?.filter((review) => (
    review.status === 'eligible'
    && enrollablePrograms.some((program) => program.id === review.program_id)
  )).length || 0
  const enrollmentAvailabilityMessage = programs.length === 0
    ? 'Add a program to see possible next steps.'
    : availablePrograms.length === 0
      ? 'This beneficiary is enrolled in all available programs.'
      : blockedProgram
        ? getProgramAvailabilityMessage(blockedProgram)
        : 'No programs are currently open for enrollment.'
  const isDashboard = active === 'Dashboard'
  const reportPrograms = reportData?.program_summary || []
  const reportTimeline = reportData?.impact_over_time || []
  const maxReportProgramCount = Math.max(1, ...reportPrograms.map((program) => Number(program.beneficiaries)))
  const maxImpactValue = Math.max(
    1,
    ...reportTimeline.flatMap((point) => [Number(point.enrolled), Number(point.completed), Number(point.placed)]),
  )
  const programDistribution = [...programs]
    .map((program) => ({
      ...program,
      beneficiaryCount: Number(program.beneficiary_count) || 0,
    }))
    .sort((first, second) => second.beneficiaryCount - first.beneficiaryCount)
  const maxProgramBeneficiaryCount = Math.max(
    0,
    ...programDistribution.map((program) => program.beneficiaryCount),
  )
  const progressValues = [
    { label: 'Currently Enrolled', count: Number(dashboardMetrics?.active_enrollments) || 0, color: 'green-dot', hex: '#31a777' },
    { label: 'Completed', count: Number(dashboardMetrics?.completed_programs) || 0, color: 'blue-dot', hex: '#64a7c3' },
    { label: 'Dropped', count: Number(dashboardMetrics?.exited_enrollments) || 0, color: 'orange-dot', hex: '#dfa44d' },
  ]
  const totalEnrollmentCount = progressValues.reduce((total, item) => total + item.count, 0)
  const activeEnrollmentEnd = totalEnrollmentCount
    ? (progressValues[0].count / totalEnrollmentCount) * 100
    : 0
  const completedEnrollmentEnd = totalEnrollmentCount
    ? activeEnrollmentEnd + (progressValues[1].count / totalEnrollmentCount) * 100
    : 0
  const progressDonutBackground = totalEnrollmentCount
    ? `conic-gradient(${progressValues[0].hex} 0 ${activeEnrollmentEnd}%, ${progressValues[1].hex} ${activeEnrollmentEnd}% ${completedEnrollmentEnd}%, ${progressValues[2].hex} ${completedEnrollmentEnd}% 100%)`
    : '#e8ece8'
  const enrollmentPercentage = (count) => (
    totalEnrollmentCount ? Math.round((count / totalEnrollmentCount) * 100) : 0
  )

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 4C11 4 5 7 5 13c0 3 2 5 5 5 6 0 10-6 10-14Z" />
              <path d="M3 21c3-5 7-9 13-12M6 13l4 1M11 8l1 4" />
            </svg>
          </div>
          <span>Nirmaan<span>One Platform</span></span>
        </div>

        <nav className="main-nav" aria-label="Main navigation">
          {nav.map(([label, icon]) => (
            <button key={label} className={active === label ? 'nav-item active' : 'nav-item'} onClick={() => {
              setActive(label)
              if (label === 'Beneficiaries' || label === 'Dashboard') loadDashboard()
              if (label === 'Eligibility') loadEligibilityApplications()
              if (label === 'Reports') loadReports()
            }}>
              <Icon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item"><Icon name="settings" /><span>Settings</span></button>
          <button className="nav-item"><Icon name="arrow" /><span>Logout</span></button>
          <div className="profile">
            <div className="profile-avatar">BK</div>
            <div>
              <strong>Bhagyashree Khemshetty</strong>
              <small>Administrator</small>
            </div>
            <button className="profile-more" aria-label="Profile menu">•••</button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">EMPOWERING LIVES. TRACKING JOURNEYS.</p>
            <h1>{isDashboard ? 'Welcome to Nirmaan One Platform' : active === 'Reports' ? 'Reports & Impact' : active}</h1>
          </div>
          <div className="top-actions">
            <label className="search-box">
              <Icon name="search" size={18} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search beneficiaries..." />
            </label>
            <button className="icon-button" aria-label="Notifications">
              <Icon name="bell" />
              <span className="notification-dot" />
            </button>
            {isDashboard && <div className="dashboard-leaf-note">
              <svg viewBox="0 0 32 32" aria-hidden="true">
                <path d="M27 4C16 4 7 8 7 17c0 4 3 7 7 7 9 0 13-9 13-20Z" />
                <path d="M4 29c4-7 10-13 18-18M8 17l5 2M15 11l1 5" />
              </svg>
              <span><small>Together for a</small><strong>Stronger tomorrow</strong></span>
            </div>}
            {active === 'Beneficiaries' && <button className="primary-button" onClick={() => setShowModal(true)}>
              <Icon name="plus" size={18} /> Add beneficiary
            </button>}
            {active === 'Programs' && <button className="primary-button" onClick={() => { setError(''); setShowProgramModal(true) }}>
              <Icon name="plus" size={18} /> Add program
            </button>}
            {active === 'Eligibility' && <button className="primary-button" onClick={() => {
              setError('')
              setEligibilityCheckForm({ beneficiary_id: '', program_id: '' })
              setShowEligibilityCheckModal(true)
            }}>
              <Icon name="plus" size={18} /> Run eligibility check
            </button>}
          </div>
        </header>

        {error && !showProgramModal && !showModal && !showEligibilityModal && !showEditProfile && !showEligibilityCheckModal && !selectedEligibilityApplication && !programDetails && <div className="error-banner" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}

        {isDashboard && <>
          <section className="metrics" aria-label="Key metrics">
            <article className="metric-card"><div className="metric-heading"><span>Total Beneficiaries</span><span className="metric-icon green"><Icon name="users" /></span></div><div className="metric-value">{beneficiaries.length.toLocaleString()} <span className="trend up">Live</span></div><p>Registered in the system</p></article>
            <article className="metric-card"><div className="metric-heading"><span>Active Programs</span><span className="metric-icon green"><Icon name="wallet" /></span></div><div className="metric-value">{programs.filter((program) => program.status === 'active').length} <span className="trend up">Active</span></div><p>Currently available</p></article>
            <article className="metric-card"><div className="metric-heading"><span>Currently Enrolled</span><span className="metric-icon green"><Icon name="users" /></span></div><div className="metric-value">{dashboardMetrics ? Number(dashboardMetrics.currently_enrolled).toLocaleString() : '—'}</div><p>Across all programs</p></article>
            <article className="metric-card"><div className="metric-heading"><span>Completed Programs</span><span className="metric-icon orange"><Icon name="chart" /></span></div><div className="metric-value">{dashboardMetrics ? Number(dashboardMetrics.completed_programs).toLocaleString() : '—'}</div><p>Successful completions</p></article>
            <article className="metric-card"><div className="metric-heading"><span>Eligible for Next Program</span><span className="metric-icon gold"><Icon name="document" /></span></div><div className="metric-value">{dashboardMetrics ? Number(dashboardMetrics.eligible_for_next_program).toLocaleString() : '—'}</div><p>Ready to progress</p></article>
          </section>

          <section className="dashboard-grid">
            <article className="panel overview-panel">
              <div className="panel-header"><div><h2>Beneficiaries by Program</h2><p>Live enrollment counts</p></div><button className="text-button" onClick={() => setActive('Programs')}>View programs <Icon name="arrow" size={15} /></button></div>
              <div className="program-bars">
                {programDistribution.length > 0
                  ? programDistribution.map((program, index) => <div className="program-bar" key={program.id}>
                    <strong>{program.beneficiaryCount.toLocaleString()}</strong>
                    <div className={`bar ${['bar-blue', 'bar-green', 'bar-purple'][index % 3]}`} style={{ height: `${Math.max(28, maxProgramBeneficiaryCount ? (program.beneficiaryCount / maxProgramBeneficiaryCount) * 110 : 28)}px` }} />
                    <span>{program.name}</span>
                  </div>)
                  : <p className="program-bars-empty">No programs to display yet.</p>}
              </div>
            </article>
            <article className="panel attention-panel">
              <div className="panel-header"><div><h2>Needs Attention</h2><p>Live eligibility and profile data</p></div></div>
              <div className="attention-item"><span className="attention-icon gold">!</span><strong>{dashboardMetrics ? Number(dashboardMetrics.eligible_for_skill_development).toLocaleString() : '—'}</strong><span>Beneficiaries eligible for Skill Development</span></div>
              <div className="attention-item"><span className="attention-icon blue">↗</span><strong>{dashboardMetrics ? Number(dashboardMetrics.ready_for_impact_hiring).toLocaleString() : '—'}</strong><span>Beneficiaries ready for Impact Hiring</span></div>
              <div className="attention-item"><span className="attention-icon red">⌑</span><strong>{dashboardMetrics ? Number(dashboardMetrics.profiles_requiring_updates).toLocaleString() : '—'}</strong><span>Profiles missing required details</span></div>
            </article>
          </section>

          <section className="dashboard-grid lower-grid dashboard-lower-grid">
            <article className="panel progress-panel">
              <div className="panel-header"><div><h2>Program Progress</h2><p>Enrollment outcomes at a glance</p></div></div>
              <div className="progress-content">
                <div className="donut" style={{ background: progressDonutBackground }}>
                  <div><strong>{totalEnrollmentCount.toLocaleString()}</strong><span>Total Enrollments</span></div>
                </div>
                <div className="progress-legend">
                  {progressValues.map((item) => <p key={item.label}><i className={`dot ${item.color}`} />{item.label}<strong>{enrollmentPercentage(item.count)}%</strong></p>)}
                </div>
              </div>
            </article>
            <article className="panel impact-panel">
              <div className="panel-header"><div><h2>Impact at a Glance</h2><p>Progress that changes lives</p></div></div>
              <div className="impact-stat"><span className="impact-mark green">↗</span><strong>{dashboardMetrics ? `${dashboardMetrics.completion_rate}%` : '—'}</strong><span>Program Completion Rate</span></div>
              <div className="impact-stat"><span className="impact-mark blue">◎</span><strong>{dashboardMetrics ? `${dashboardMetrics.progression_rate}%` : '—'}</strong><span>Progressed to Another Program</span></div>
              <div className="impact-stat"><span className="impact-mark purple">♧</span><strong>{dashboardMetrics ? `${dashboardMetrics.placement_rate}%` : '—'}</strong><span>Successfully Placed</span></div>
            </article>
            <article className="panel dashboard-inspiration">
              <div>
                <span className="inspiration-kicker">GROWING TOGETHER</span>
                <p>“Every journey matters.”</p>
                <small>People. Programs. Brighter futures.</small>
              </div>
              <svg className="inspiration-illustration" viewBox="0 0 220 118" role="img" aria-label="A person looking toward a growing tree">
                <circle cx="177" cy="31" r="20" fill="#f3d87a" />
                <path d="M0 94c42-30 78-21 118-4s69 16 102-8v36H0Z" fill="#cfe5c9" />
                <path d="M0 107c45-19 87-13 126 1s66 8 94-7v17H0Z" fill="#88b99a" />
                <path d="M44 97V53m0 22L30 61m14 4 14-13" fill="none" stroke="#477c5d" strokeWidth="4" strokeLinecap="round" />
                <circle cx="30" cy="57" r="9" fill="#5a9a70" />
                <circle cx="59" cy="48" r="11" fill="#77b27e" />
                <circle cx="44" cy="43" r="13" fill="#4d9469" />
                <circle cx="143" cy="68" r="6" fill="#374b44" />
                <path d="m138 76-5 20m5-20 9 17m-11-12-9 9m11-9 9-7" fill="none" stroke="#365d4c" strokeWidth="4" strokeLinecap="round" />
                <path d="m134 77 9 2 3 13-11 2Z" fill="#d58c59" />
              </svg>
            </article>
          </section>
        </>}

        {active !== 'Programs' && active !== 'Eligibility' && active !== 'Reports' && <section className="panel beneficiaries-panel">
          <div className="panel-header">
            <div><h2>{isDashboard ? 'Recent Beneficiaries' : active === 'Beneficiaries' ? 'All Beneficiaries' : active}</h2><p>{isDashboard ? 'Latest registrations and updates' : active === 'Beneficiaries' ? 'Search and manage beneficiary profiles' : 'Program information and platform updates'}</p></div>
            {isDashboard && <button className="text-button" onClick={() => setActive('Beneficiaries')}>View all <Icon name="arrow" size={15} /></button>}
          </div>
          {active === 'Beneficiaries' && <div className="beneficiary-filters">
            <label><span>Program</span><select value={programFilter} onChange={(event) => setProgramFilter(event.target.value)}><option value="">All Programs</option>{programs.map((program) => <option key={program.id} value={program.name}>{program.name}</option>)}</select></label>
            <label><span>Status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All Statuses</option><option value="active">Active</option><option value="completed">Completed</option><option value="exited">Exited</option><option value="registered">Registered</option></select></label>
            <label><span>Location</span><select value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)}><option value="">All Locations</option>{locations.map((location) => <option key={location} value={location}>{location}</option>)}</select></label>
            <button type="button" className="filter-search" onClick={loadDashboard}>Search</button>
          </div>}
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Beneficiary</th><th>Age</th><th>Gender</th><th>Location</th><th>Current Program</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id} onClick={() => openProfile(item)} className="beneficiary-row">
                    <td><strong>BEN-{item.id.slice(0, 8).toUpperCase()}</strong></td>
                    <td><div className="person"><div className="avatar violet">{initials(item.full_name)}</div><div><strong>{item.full_name}</strong><span>Beneficiary profile</span></div></div></td>
                    <td>{item.age ?? '—'}</td>
                    <td>{item.gender || '—'}</td>
                    <td>{item.location || '—'}</td>
                    <td>{item.current_program || '—'}</td>
                    <td><span className={`status ${item.journey_status || 'registered'}`}><i />{(item.journey_status || 'registered').replace(/^\w/, (letter) => letter.toUpperCase())}</span></td>
                    <td><button className="row-menu" aria-label={`View profile for ${item.full_name}`} onClick={(event) => { event.stopPropagation(); openProfile(item) }}>View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && <div className="empty-state">No beneficiaries match the selected search and filters.</div>}
          </div>
        </section>}

        {active === 'Programs' && <section className="program-catalog" aria-label="Programs">
          {programs.map((program) => <article className="panel catalog-card" key={program.id}>
            <span className="catalog-icon"><Icon name="wallet" /></span>
            <h2><button type="button" className="catalog-title" onClick={() => showProgramDetails(program)}>{program.name}</button></h2>
            <p>{program.description || 'Supporting beneficiaries with opportunities for a brighter future.'}</p>
            <span className="program-count">{program.beneficiary_count || 0} enrolled</span>
            <div className="catalog-actions">
              <button type="button" className="text-button" onClick={() => showProgramDetails(program)}>View details <Icon name="arrow" size={15} /></button>
              <button type="button" className="text-button" onClick={() => showProgramBeneficiaries(program)}>View beneficiaries <Icon name="arrow" size={15} /></button>
              <button
                type="button"
                className="danger-button catalog-delete-button"
                onClick={() => deleteProgram(program)}
                disabled={deletingProgramId === program.id || program.beneficiary_count > 0}
                aria-label={program.beneficiary_count > 0
                  ? `Cannot delete ${program.name} while beneficiaries are enrolled`
                  : `Delete ${program.name}`}
                title={program.beneficiary_count > 0 ? 'Unenroll beneficiaries before deleting this program' : undefined}
              >
                {deletingProgramId === program.id ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </article>)}
          {programs.length === 0 && <div className="panel empty-state">No programs are available yet.</div>}
        </section>}

        {active === 'Eligibility' && <section className="panel eligibility-screen" aria-label="Eligibility applications">
          <div className="panel-header">
            <div><h2>Eligibility applications</h2><p>Review assessment results and recorded documents</p></div>
          </div>
          <div className="table-wrap">
            <table className="eligibility-table">
              <thead>
                <tr>
                  <th>Beneficiary</th>
                  <th>Program Applied</th>
                  <th>Eligibility Status</th>
                  <th>Score</th>
                  <th>Reason</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {eligibilityApplications.map((application) => (
                  <tr key={`${application.beneficiary_id}-${application.program_id}`}>
                    <td>{application.beneficiary_name}</td>
                    <td>{application.program_name}</td>
                    <td><span className={`status ${application.status}`}><i />{application.status === 'pending' ? 'Pending Review' : formatStatus(application.status)}</span></td>
                    <td>{application.score === null ? '—' : `${application.score}%`}</td>
                    <td className="eligibility-reason" title={application.reason}>{application.reason}</td>
                    <td><button type="button" className="row-menu" onClick={() => openEligibilityApplication(application)}>{application.status === 'pending' ? 'Review' : 'View'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {eligibilityApplications.length === 0 && <div className="empty-state">No applications yet. Run an eligibility check to add one.</div>}
          </div>
        </section>}

        {active === 'Reports' && <section className="reports-page" aria-label="Reports and impact">
          <div className="reports-heading">
            <div>
              <h2>Track your program impact and create a better future</h2>
              <p>Metrics and participation are based on beneficiaries registered in the selected period</p>
            </div>
            <label className="report-period-control">
              <span>Reporting period</span>
              <select value={reportMonths} onChange={(event) => {
                const months = Number(event.target.value)
                setReportMonths(months)
                loadReports(months)
              }}>
                <option value={3}>Last 3 Months</option>
                <option value={6}>Last 6 Months</option>
                <option value={12}>Last 12 Months</option>
                <option value={24}>Last 24 Months</option>
              </select>
            </label>
          </div>

          <div className="report-metrics" aria-label="Impact metrics">
            <article className="report-metric-card">
              <span className="report-metric-icon green"><Icon name="chart" /></span>
              <strong>{reportData ? `${reportData.completion_rate}%` : '—'}</strong>
              <span>Program Completion Rate</span>
            </article>
            <article className="report-metric-card">
              <span className="report-metric-icon blue"><Icon name="arrow" /></span>
              <strong>{reportData ? `${reportData.progression_rate}%` : '—'}</strong>
              <span>Progressed to Another Program</span>
            </article>
            <article className="report-metric-card">
              <span className="report-metric-icon purple"><Icon name="users" /></span>
              <strong>{reportData ? Number(reportData.eligible_next_step).toLocaleString() : '—'}</strong>
              <span>Eligible for Next Step</span>
            </article>
            <article className="report-metric-card">
              <span className="report-metric-icon mint"><Icon name="chart" /></span>
              <strong>{reportData ? Number(reportData.successfully_placed).toLocaleString() : '—'}</strong>
              <span>Successfully Placed</span>
            </article>
          </div>

          {reportsLoading && <div className="report-loading" role="status">Loading report data…</div>}
          {!reportsLoading && reportData && <div className="report-chart-grid">
            <article className="panel report-panel program-progress-report">
              <div className="panel-header">
                <div><h2>Beneficiary Progress Across Programs</h2><p>Participation by beneficiaries registered in the selected period</p></div>
              </div>
              {reportPrograms.length > 0 ? (
                <div className="report-bars">
                  {reportPrograms.map((program, index) => {
                    const colors = ['report-bar-blue', 'report-bar-green', 'report-bar-purple', 'report-bar-orange']
                    return (
                      <div className="report-bar-item" key={program.id}>
                        <strong>{Number(program.beneficiaries).toLocaleString()}</strong>
                        <div className="report-bar-track"><div className={`report-bar ${colors[index % colors.length]}`} style={{ height: `${Math.max(4, (program.beneficiaries / maxReportProgramCount) * 142)}px` }} /></div>
                        <span title={program.name}>{program.name}</span>
                      </div>
                    )
                  })}
                </div>
              ) : <div className="report-empty">No program enrollment data yet.</div>}
            </article>

            <article className="panel report-panel journey-funnel-panel">
              <div className="panel-header">
                <div><h2>Program Journey Funnel</h2><p>Current outcomes for the selected registration cohort</p></div>
              </div>
              <div className="journey-funnel">
                {[
                  ['Total Beneficiaries', reportData.beneficiaries, 'funnel-total'],
                  ['Currently Enrolled', reportData.currently_enrolled_beneficiaries, 'funnel-enrolled'],
                  ['Completed', reportData.completed_beneficiaries, 'funnel-completed'],
                  ['Placed', reportData.successfully_placed, 'funnel-placed'],
                ].map(([label, count, color]) => {
                  const maxCount = Math.max(1, reportData.beneficiaries)
                  return (
                    <div className="funnel-row" key={label}>
                      <div className="funnel-label"><span>{label}</span><strong>{Number(count).toLocaleString()}</strong></div>
                      <div className="funnel-track"><div className={`funnel-bar ${color}`} style={{ width: `${count ? Math.max(5, (count / maxCount) * 100) : 0}%` }} /></div>
                    </div>
                  )
                })}
              </div>
            </article>

            <article className="panel report-panel impact-trend-panel">
              <div className="panel-header">
                <div><h2>Impact Over Time</h2><p>Current outcomes by beneficiary registration month</p></div>
              </div>
              {reportTimeline.length > 0 ? (
                <>
                  <div className="impact-trend-chart">
                    <svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-label="Enrolled, completed, and placed beneficiaries over time">
                      {[0, 1, 2, 3].map((line) => <line key={line} x1="20" x2="590" y1={20 + line * 42} y2={20 + line * 42} className="trend-gridline" />)}
                      {[
                        ['enrolled', 'trend-enrolled'],
                        ['completed', 'trend-completed'],
                        ['placed', 'trend-placed'],
                      ].map(([key, color]) => {
                        const values = reportTimeline.map((point) => Number(point[key]))
                        const points = values.map((value, index) => {
                          const x = reportTimeline.length === 1 ? 305 : 20 + index * (570 / (reportTimeline.length - 1))
                          const y = 154 - (value / maxImpactValue) * 125
                          return `${x},${y}`
                        }).join(' ')
                        return (
                          <g key={key} className={color}>
                            <polyline points={points} />
                            {values.map((value, index) => {
                              const x = reportTimeline.length === 1 ? 305 : 20 + index * (570 / (reportTimeline.length - 1))
                              const y = 154 - (value / maxImpactValue) * 125
                              return <circle key={`${key}-${index}`} cx={x} cy={y} r="3.5" />
                            })}
                          </g>
                        )
                      })}
                    </svg>
                  </div>
                  <div className="impact-trend-labels">
                    {reportTimeline.map((point) => <span key={point.month_start}>{point.label}</span>)}
                  </div>
                  <div className="report-chart-legend">
                    <span><i className="trend-dot enrolled-dot" />Enrolled</span>
                    <span><i className="trend-dot completed-dot" />Completed</span>
                    <span><i className="trend-dot placed-dot" />Placed</span>
                  </div>
                </>
              ) : <div className="report-empty">No impact data in this period.</div>}
            </article>
          </div>}
        </section>}

        {active === 'Demand Map' && <DemandCapacityMap />}
      </main>

      {showModal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowModal(false)}>
          <form className="modal beneficiary-modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={createBeneficiary}>
            <div className="modal-header"><div><h2>Add beneficiary</h2><p>Create a new beneficiary profile</p></div><button type="button" onClick={() => setShowModal(false)} aria-label="Close">×</button></div>
            {error && <div className="error-banner" role="alert">{error}</div>}
            <div className="beneficiary-form-grid">
              <h3 className="beneficiary-form-heading">Personal details</h3>
              <label className="full-width">Full name<input required maxLength={200} name="full_name" value={beneficiaryForm.full_name} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, full_name: event.target.value })} placeholder="Enter full name" /></label>
              <label>Date of birth<input required type="date" max={currentDate} name="date_of_birth" value={beneficiaryForm.date_of_birth} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, date_of_birth: event.target.value })} /></label>
              <label>Age (optional)<input type="number" min="0" max="150" name="age" value={beneficiaryForm.age} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, age: event.target.value })} /></label>
              <label>Phone number<input required type="tel" maxLength={40} name="phone_number" value={beneficiaryForm.phone_number} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, phone_number: event.target.value })} /></label>
              <label>Email (optional)<input type="email" maxLength={254} name="email" value={beneficiaryForm.email} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, email: event.target.value })} /></label>
              <label>Gender (optional)<input maxLength={100} name="gender" value={beneficiaryForm.gender} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, gender: event.target.value })} /></label>
              <label>Locality / village<input required maxLength={200} name="location" value={beneficiaryForm.location} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, location: event.target.value })} /></label>
              <label className="full-width">Address (optional)<input maxLength={500} name="address" value={beneficiaryForm.address} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, address: event.target.value })} /></label>

              <h3 className="beneficiary-form-heading">Education and placement</h3>
              <label>Highest qualification<input maxLength={150} name="highest_qualification" value={beneficiaryForm.highest_qualification} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, highest_qualification: event.target.value })} placeholder="e.g. Higher secondary" /></label>
              <label>Institution<input maxLength={200} name="institution_name" value={beneficiaryForm.institution_name} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, institution_name: event.target.value })} /></label>
              <label>Completion year<input type="number" min="1900" max={currentYear} name="completion_year" value={beneficiaryForm.completion_year} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, completion_year: event.target.value })} /></label>
              <label>Education status<input maxLength={100} name="education_status" value={beneficiaryForm.education_status} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, education_status: event.target.value })} placeholder="e.g. Completed" /></label>
              <label>Placement status<select name="placement_status" value={beneficiaryForm.placement_status} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, placement_status: event.target.value })}>
                <option value="">Not provided</option>
                {placementStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select></label>
              <label className="full-width">Documents on file (names only)<input maxLength={1000} value={beneficiaryForm.uploaded_documents.join(', ')} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, uploaded_documents: event.target.value.split(',').map((document) => document.trim()).filter(Boolean) })} placeholder="e.g. ID proof, Income proof" /><small>Enter document names separated by commas; files are not uploaded.</small></label>

              <h3 className="beneficiary-form-heading">Initial enrollment (optional)</h3>
              <label>Initial program<select name="initial_program_id" value={beneficiaryForm.initial_program_id} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, initial_program_id: event.target.value })}><option value="">No enrollment yet</option>{programs.filter((program) => program.status === 'active').map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}</select></label>
              <label>Enrollment date<input type="date" max={currentDate} name="initial_enrollment_date" value={beneficiaryForm.initial_enrollment_date} onChange={(event) => setBeneficiaryForm({ ...beneficiaryForm, initial_enrollment_date: event.target.value })} /></label>
            </div>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowModal(false)}>Cancel</button><button type="submit" className="primary-button">Create beneficiary</button></div>
          </form>
        </div>
      )}

      {showProgramModal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowProgramModal(false)}>
          <form className="modal program-form-modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={createProgram}>
            <div className="modal-header"><div><h2>Add program</h2><p>Create a program for your beneficiaries</p></div><button type="button" onClick={() => setShowProgramModal(false)} aria-label="Close">×</button></div>
            {error && <div className="error-banner" role="alert">{error}</div>}
            <label>Program name<input required maxLength={200} value={programName} onChange={(event) => setProgramName(event.target.value)} placeholder="e.g. School Adoption" /></label>
            <label>Program code<input required maxLength={100} value={programCode} onChange={(event) => setProgramCode(event.target.value)} placeholder="e.g. SCHOOL-2026" /></label>
            <label>Program start date<input required type="date" value={programStartDate} onChange={(event) => setProgramStartDate(event.target.value)} /></label>
            <label>Program end date<input type="date" min={programStartDate || undefined} value={programEndDate} onChange={(event) => setProgramEndDate(event.target.value)} /></label>
            <label>Status<select required value={programStatus} onChange={(event) => setProgramStatus(event.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="closed">Closed</option></select></label>
            <label>Description<textarea value={programDescription} onChange={(event) => setProgramDescription(event.target.value)} placeholder="Describe the program" rows={3} /></label>
            <label>Minimum age<input type="number" min="0" max="150" step="1" value={programMinimumAge} onChange={(event) => setProgramMinimumAge(event.target.value)} /></label>
            <label>Maximum age<input type="number" min="0" max="150" step="1" value={programMaximumAge} onChange={(event) => setProgramMaximumAge(event.target.value)} /></label>
            <label>Required education<input maxLength={100} value={programRequiredEducation} onChange={(event) => setProgramRequiredEducation(event.target.value)} placeholder="e.g. Class 12 completed" /></label>
            <label>Passout year from<input type="number" min="1900" max={currentYear} step="1" value={programMinimumCompletionYear} onChange={(event) => setProgramMinimumCompletionYear(event.target.value)} placeholder="e.g. 2024" /></label>
            <label>Passout year to<input type="number" min={programMinimumCompletionYear || 1900} max={currentYear} step="1" value={programMaximumCompletionYear} onChange={(event) => setProgramMaximumCompletionYear(event.target.value)} placeholder="e.g. 2026" /></label>
            <label>Eligible localities (comma-separated)<textarea value={programEligibleLocations} onChange={(event) => setProgramEligibleLocations(event.target.value)} placeholder="e.g. Pune, Mumbai" rows={2} /></label>
            <label>Required documents (comma-separated)<textarea value={programRequiredDocuments} onChange={(event) => setProgramRequiredDocuments(event.target.value)} placeholder="e.g. ID proof, Income proof" rows={2} /></label>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowProgramModal(false)}>Cancel</button><button type="submit" className="primary-button">Create program</button></div>
          </form>
        </div>
      )}

      {showEligibilityCheckModal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowEligibilityCheckModal(false)}>
          <form className="modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={runEligibilityCheck}>
            <div className="modal-header"><div><h2>Run eligibility check</h2><p>Create an application assessment for a beneficiary and program</p></div><button type="button" onClick={() => setShowEligibilityCheckModal(false)} aria-label="Close">×</button></div>
            {error && <div className="error-banner" role="alert">{error}</div>}
            <label>Beneficiary<select required value={eligibilityCheckForm.beneficiary_id} onChange={(event) => setEligibilityCheckForm({ ...eligibilityCheckForm, beneficiary_id: event.target.value })}><option value="">Choose a beneficiary</option>{beneficiaries.map((beneficiary) => <option key={beneficiary.id} value={beneficiary.id}>{beneficiary.full_name}</option>)}</select></label>
            <label>Program<select required value={eligibilityCheckForm.program_id} onChange={(event) => setEligibilityCheckForm({ ...eligibilityCheckForm, program_id: event.target.value })}><option value="">Choose a program</option>{programs.filter((program) => program.status === 'active').map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}</select></label>
            <p className="form-hint">The assessment checks program rules and the beneficiary's recorded documents.</p>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowEligibilityCheckModal(false)}>Cancel</button><button type="submit" className="primary-button">Run check</button></div>
          </form>
        </div>
      )}

      {selectedEligibilityApplication && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setSelectedEligibilityApplication(null)}>
          <form className="modal eligibility-detail-modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={saveApplicationReview}>
            <div className="modal-header">
              <div><h2>Eligibility details</h2><p>{selectedEligibilityApplication.beneficiary_name} · {selectedEligibilityApplication.program_name}</p></div>
              <button type="button" onClick={() => setSelectedEligibilityApplication(null)} aria-label="Close">×</button>
            </div>
            {error && <div className="error-banner" role="alert">{error}</div>}
            <div className="eligibility-summary">
              <div><span>Status</span><strong className={`status ${selectedEligibilityApplication.status}`}><i />{selectedEligibilityApplication.status === 'pending' ? 'Pending Review' : formatStatus(selectedEligibilityApplication.status)}</strong></div>
              <div><span>Eligibility score</span><strong>{selectedEligibilityApplication.score === null ? '—' : `${selectedEligibilityApplication.score}%`}</strong></div>
            </div>
            <div className="eligibility-meta">
              <div><span>Application date</span><strong>{formatDate(selectedEligibilityApplication.application_date)}</strong></div>
              <div><span>Review date</span><strong>{formatDate(selectedEligibilityApplication.review_date)}</strong></div>
              <div><span>Reviewer</span><strong>{selectedEligibilityApplication.reviewer_name || 'Not reviewed'}</strong></div>
            </div>
            <section className="eligibility-detail-section">
              <h3>Eligibility checks</h3>
              {selectedEligibilityApplication.checks.length > 0
                ? <ul className="eligibility-check-list">{selectedEligibilityApplication.checks.map((check) => <li className={check.passed ? 'passed' : 'failed'} key={check.key}><span aria-hidden="true">{check.passed ? '✓' : '×'}</span><div><strong>{check.label}</strong><p>{check.message}</p></div></li>)}</ul>
                : <p className="profile-empty">No automatic checks were recorded for this application.</p>}
            </section>
            <div className="eligibility-meta">
              <div><span>Criteria matched</span><strong>{selectedEligibilityApplication.criteria_matched.length ? selectedEligibilityApplication.criteria_matched.join(', ') : 'None'}</strong></div>
              <div><span>Missing documents</span><strong>{selectedEligibilityApplication.missing_documents.length ? selectedEligibilityApplication.missing_documents.join(', ') : 'None'}</strong></div>
              <div className="eligibility-reason-detail"><span>Reason</span><strong>{selectedEligibilityApplication.reason}</strong></div>
            </div>
            {selectedEligibilityApplication.status === 'pending' && <>
              <label>Review decision<select required value={applicationReviewForm.status} onChange={(event) => setApplicationReviewForm({ ...applicationReviewForm, status: event.target.value })}><option value="">Choose a decision</option><option value="eligible">Eligible</option><option value="not_eligible">Not eligible</option></select></label>
              <label>Reviewer name<input required maxLength={200} value={applicationReviewForm.reviewer_name} onChange={(event) => setApplicationReviewForm({ ...applicationReviewForm, reviewer_name: event.target.value })} /></label>
              <label>Review notes (optional)<textarea maxLength={2000} rows={3} value={applicationReviewForm.notes} onChange={(event) => setApplicationReviewForm({ ...applicationReviewForm, notes: event.target.value })} placeholder="Add a review reason" /></label>
            </>}
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setSelectedEligibilityApplication(null)}>Close</button>
              {selectedEligibilityApplication.status === 'pending' && <button type="submit" className="primary-button">Save review</button>}
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div className="journey-backdrop" role="presentation" onMouseDown={() => setSelected(null)}>
          <aside className="journey-panel profile-panel" onMouseDown={(event) => event.stopPropagation()} aria-label="Beneficiary 360 profile">
            <div className="journey-header">
              <div><p className="eyebrow">BENEFICIARY 360° PROFILE</p><div className="profile-identity"><div className="avatar violet">{initials(selected.full_name)}</div><div><h2>{selected.full_name}</h2><small>BEN-{selected.id.slice(0, 8).toUpperCase()}</small></div></div><div className="profile-summary">{selected.age != null && <span>Age {selected.age}</span>}{selected.gender && <span>{selected.gender}</span>}{selected.location && <span>{selected.location}</span>}</div></div>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close journey">×</button>
            </div>
            <div className="journey-actions">
              <button type="button" className="primary-button" onClick={editBeneficiaryProfile}>Edit profile</button>
              <button type="button" className="danger-button" onClick={deleteBeneficiary}>Delete</button>
            </div>
            <nav className="profile-tabs" aria-label="Profile sections">
              {['Overview', 'Personal details', 'Education', 'Documents', 'Notes'].map((tab) => <button key={tab} type="button" className={profileTab === tab ? 'active' : ''} onClick={() => setProfileTab(tab)}>{tab}</button>)}
            </nav>
            {profileTab === 'Overview' && <div className="profile-overview">
              <section className="profile-section profile-journey-section">
                <h3>Beneficiary Journey</h3>
                <div className="journey-status-summary">
                  <span><strong>{selected.enrollments?.filter((item) => item.status === 'completed').length || 0}</strong> Completed</span>
                  <span><strong>{selected.enrollments?.filter((item) => item.status === 'active').length || 0}</strong> Current</span>
                  <span><strong>{eligibleProgramCount}</strong> Eligible</span>
                </div>
                <div className="timeline">
                  {journey.map((item) => <article className="timeline-item" key={`${item.type}-${item.reference_id}-${item.occurred_at}`}>
                    <div className={`timeline-dot ${item.type} ${item.status || ''}`} />
                    <div className="timeline-content">
                      <div><strong>{item.title}</strong>{item.status && <span className={`status ${item.status}`}><i />{formatStatus(item.status)}</span>}</div>
                      {item.description && <p>{item.description}</p>}
                      {item.program_name && <small>{item.program_name}</small>}
                      <time>{formatDate(item.occurred_at)}</time>
                    </div>
                  </article>)}
                  {journey.length === 0 && <div className="empty-state">No journey events found</div>}
                </div>
              </section>
              <div className="profile-side-column">
                {enrollmentError && <div className="error-banner profile-enrollment-error" role="alert">{enrollmentError}<button type="button" onClick={() => setEnrollmentError('')} aria-label="Dismiss enrollment error">×</button></div>}
                <section className="profile-section suggested-program">
                  <h3>Suggested Next Program</h3>
                  {nextProgram && blockedProgram && <p className="program-unavailable-notice">{getProgramAvailabilityMessage(blockedProgram)}</p>}
                  {nextProgram
                    ? <><div className="suggested-program-title"><strong>{nextProgram.name}</strong><span className={`status ${nextProgramReview?.status || 'pending'}`}><i />{nextProgramReview ? formatStatus(nextProgramReview.status) : 'Review needed'}</span></div><p>{nextProgram.description || 'Review this program as a possible next step.'}</p><ul className="eligibility-checklist"><li>Review program requirements</li><li>Confirm beneficiary readiness</li><li>Discuss next steps with the beneficiary</li></ul><div className="suggested-actions"><button type="button" className="secondary-button" onClick={() => reviewEligibility(nextProgram)}>Review Eligibility</button><button type="button" className="primary-button" disabled={nextProgramReview?.status === 'not_eligible'} title={nextProgramReview?.status === 'not_eligible' ? 'Beneficiary was marked not eligible' : 'Enroll beneficiary'} onClick={() => enrollInProgram(nextProgram.id)}>Enroll</button></div>{eligibilityNote && <p className="eligibility-note" role="status">{eligibilityNote}</p>}</>
                    : <p className="program-unavailable-notice">{enrollmentAvailabilityMessage}</p>}
                </section>
                <section className="profile-section profile-programs">
                  <div className="profile-section-heading"><h3>Programs & milestones</h3>{enrollablePrograms.length > 0 && <div className="enroll-controls"><select aria-label="Select program to enroll" value={enrollmentProgramId} onChange={(event) => { setEnrollmentProgramId(event.target.value); setEnrollmentError('') }}><option value="">Choose a program</option>{enrollablePrograms.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}</select><button type="button" className="secondary-button" disabled={!enrollmentProgramId} onClick={() => reviewEligibility(enrollablePrograms.find((program) => program.id === enrollmentProgramId))}>Review eligibility</button><button type="button" className="primary-button" disabled={!enrollmentProgramId || selected.eligibility_reviews?.find((review) => review.program_id === enrollmentProgramId)?.status === 'not_eligible'} onClick={() => enrollInProgram(enrollmentProgramId)}>Enroll</button></div>}</div>
                  {!enrollablePrograms.length && availablePrograms.length > 0 && <p className="program-unavailable-notice">{enrollmentAvailabilityMessage}</p>}
                  {selected.enrollments?.length
                    ? selected.enrollments.map((enrollment) => <article className="enrollment-card" key={enrollment.id}>
                      <div className="enrollment-heading"><strong>{enrollment.program_name}</strong><span className={`status ${enrollment.status}`}><i />{formatStatus(enrollment.status)}</span></div>
                      <small>Started {formatDate(enrollment.started_on)}</small>
                      <form
                        key={`${enrollment.id}-${enrollment.status}-${enrollment.ended_on || ''}`}
                        className="enrollment-update-form"
                        onSubmit={(event) => updateEnrollment(event, enrollment.id)}
                      >
                        <label>Status<select name="status" defaultValue={enrollment.status}>
                          <option value="active">Active</option>
                          <option value="completed">Completed</option>
                          <option value="exited">Exited</option>
                        </select></label>
                        <button type="submit" className="secondary-button">Save enrollment</button>
                        <small className="enrollment-update-help">Mark as Completed to include this enrollment in the completion-rate metric.</small>
                      </form>
                      {enrollment.milestones?.length > 0 && <ul>{enrollment.milestones.map((milestone) => <li key={milestone.id}>{milestone.title}<span>{milestone.completed_at ? 'Completed' : 'In progress'}</span></li>)}</ul>}
                    </article>)
                    : <p className="profile-empty">No program enrollments yet.</p>}
                </section>
                {selected.referrals?.length > 0 && <section className="profile-section">
                  <h3>Referrals</h3>
                  {selected.referrals.map((referral) => <article className="referral-card" key={referral.id}><strong>{referral.target_program_name}</strong><span className={`status ${referral.status}`}>{referral.status}</span>{referral.notes && <p>{referral.notes}</p>}</article>)}
                </section>}
              </div>
            </div>}
            {profileTab === 'Personal details' && <section className="profile-section">
              <h3>Personal details</h3>
              <dl className="profile-details">
                <div><dt>Full name</dt><dd>{selected.full_name}</dd></div>
                <div><dt>Date of birth</dt><dd>{formatDate(selected.date_of_birth)}</dd></div>
                <div><dt>Age</dt><dd>{selected.age ?? 'Not provided'}</dd></div>
                <div><dt>Gender</dt><dd>{selected.gender || 'Not provided'}</dd></div>
                <div><dt>Phone</dt><dd>{selected.phone_number || 'Not provided'}</dd></div>
                <div><dt>Email</dt><dd>{selected.email || 'Not provided'}</dd></div>
                <div><dt>Locality</dt><dd>{selected.location || 'Not provided'}</dd></div>
                <div><dt>Address</dt><dd>{selected.address || 'Not provided'}</dd></div>
                <div><dt>Registered</dt><dd>{formatDate(selected.created_at)}</dd></div>
              </dl>
            </section>}
            {profileTab === 'Education' && <section className="profile-section">
              <h3>Education and placement</h3>
              <dl className="profile-details">
                <div><dt>Highest qualification</dt><dd>{selected.highest_qualification || 'Not provided'}</dd></div>
                <div><dt>Institution</dt><dd>{selected.institution_name || 'Not provided'}</dd></div>
                <div><dt>Completion year</dt><dd>{selected.completion_year ?? 'Not provided'}</dd></div>
                <div><dt>Education status</dt><dd>{selected.education_status || 'Not provided'}</dd></div>
                <div><dt>Placement status</dt><dd>{selected.placement_status || 'Not provided'}</dd></div>
              </dl>
            </section>}
            {profileTab === 'Documents' && <section className="profile-section">
              <h3>Documents on file</h3>
              {selected.uploaded_documents?.length
                ? <ul className="document-list">{selected.uploaded_documents.map((document) => <li key={document}>{document}</li>)}</ul>
                : <p className="profile-empty">No document names have been recorded.</p>}
            </section>}
            {profileTab === 'Notes' && <section className="profile-placeholder"><h3>Notes</h3><p>No notes have been added to this profile.</p></section>}
          </aside>
        </div>
      )}

      {showEditProfile && selected && <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowEditProfile(false)}>
        <form className="modal beneficiary-modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={saveBeneficiaryProfile}>
          <div className="modal-header"><div><h2>Edit beneficiary profile</h2><p>Update personal details</p></div><button type="button" onClick={() => setShowEditProfile(false)} aria-label="Close">×</button></div>
          {error && <div className="error-banner" role="alert">{error}</div>}
          <div className="beneficiary-form-grid">
            <label className="full-width">Full name<input required maxLength={200} value={profileForm.full_name} onChange={(event) => setProfileForm({ ...profileForm, full_name: event.target.value })} /></label>
            <label>Date of birth<input type="date" max={currentDate} value={profileForm.date_of_birth} onChange={(event) => setProfileForm({ ...profileForm, date_of_birth: event.target.value })} /></label>
            <label>Age<input type="number" min="0" max="150" value={profileForm.age} onChange={(event) => setProfileForm({ ...profileForm, age: event.target.value })} /></label>
            <label>Phone number<input type="tel" maxLength={40} value={profileForm.phone_number} onChange={(event) => setProfileForm({ ...profileForm, phone_number: event.target.value })} /></label>
            <label>Email<input type="email" maxLength={254} value={profileForm.email} onChange={(event) => setProfileForm({ ...profileForm, email: event.target.value })} /></label>
            <label>Gender<input maxLength={100} value={profileForm.gender} onChange={(event) => setProfileForm({ ...profileForm, gender: event.target.value })} /></label>
            <label>Locality / village<input maxLength={200} value={profileForm.location} onChange={(event) => setProfileForm({ ...profileForm, location: event.target.value })} /></label>
            <label className="full-width">Address<input maxLength={500} value={profileForm.address} onChange={(event) => setProfileForm({ ...profileForm, address: event.target.value })} /></label>
            <h3 className="beneficiary-form-heading">Education and placement</h3>
            <label>Highest qualification<input maxLength={150} value={profileForm.highest_qualification} onChange={(event) => setProfileForm({ ...profileForm, highest_qualification: event.target.value })} /></label>
            <label>Institution<input maxLength={200} value={profileForm.institution_name} onChange={(event) => setProfileForm({ ...profileForm, institution_name: event.target.value })} /></label>
            <label>Completion year<input type="number" min="1900" max={currentYear} value={profileForm.completion_year} onChange={(event) => setProfileForm({ ...profileForm, completion_year: event.target.value })} /></label>
            <label>Education status<input maxLength={100} value={profileForm.education_status} onChange={(event) => setProfileForm({ ...profileForm, education_status: event.target.value })} /></label>
            <label>Placement status<select value={profileForm.placement_status} onChange={(event) => setProfileForm({ ...profileForm, placement_status: event.target.value })}>
              <option value="">Not provided</option>
              {placementStatusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              {profileForm.placement_status
                && !placementStatusOptions.some((option) => option.value === profileForm.placement_status)
                && <option value={profileForm.placement_status}>{profileForm.placement_status}</option>}
            </select><small>Select “Successfully placed” to count this beneficiary in the dashboard metric.</small></label>
            <label className="full-width">Documents on file (names only)<input maxLength={1000} value={profileForm.uploaded_documents.join(', ')} onChange={(event) => setProfileForm({ ...profileForm, uploaded_documents: event.target.value.split(',').map((document) => document.trim()).filter(Boolean) })} placeholder="e.g. ID proof, Income proof" /><small>Enter document names separated by commas; files are not uploaded.</small></label>
          </div>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowEditProfile(false)}>Cancel</button><button type="submit" className="primary-button">Save changes</button></div>
        </form>
      </div>}

      {showEligibilityModal && selected && <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowEligibilityModal(false)}>
        <form className="modal eligibility-review-modal" onMouseDown={(event) => event.stopPropagation()} onSubmit={saveEligibilityReview}>
          <div className="modal-header"><div><h2>Review program eligibility</h2><p>Record a manual decision for {selected.full_name}</p></div><button type="button" onClick={() => setShowEligibilityModal(false)} aria-label="Close">×</button></div>
          {error && <div className="error-banner" role="alert">{error}</div>}
          <label>Program<select required value={eligibilityForm.program_id} onChange={(event) => {
            const review = selected.eligibility_reviews?.find((item) => item.program_id === event.target.value)
            setEligibilityForm({
              program_id: event.target.value,
              status: review?.status || '',
              notes: review?.notes || '',
              reviewer_name: review?.reviewer_name || '',
            })
          }}>{enrollablePrograms.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}</select></label>
          <label>Eligibility decision<select required value={eligibilityForm.status} onChange={(event) => setEligibilityForm({ ...eligibilityForm, status: event.target.value })}><option value="">Choose a decision</option><option value="eligible">Eligible</option><option value="not_eligible">Not eligible</option></select></label>
          <label>Reviewer name<input required maxLength={200} value={eligibilityForm.reviewer_name} onChange={(event) => setEligibilityForm({ ...eligibilityForm, reviewer_name: event.target.value })} /></label>
          <label>Review notes<textarea maxLength={2000} rows={3} value={eligibilityForm.notes} onChange={(event) => setEligibilityForm({ ...eligibilityForm, notes: event.target.value })} placeholder="Add the reason for this decision" /></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowEligibilityModal(false)}>Cancel</button><button type="submit" className="primary-button">Save review</button></div>
        </form>
      </div>}

      {selectedProgram && <div className="modal-backdrop" role="presentation" onMouseDown={() => setSelectedProgram(null)}>
        <section className="modal program-modal" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-header"><div><h2>{selectedProgram.name}</h2><p>{selectedProgram.description || 'Program beneficiaries'}</p></div><button type="button" onClick={() => setSelectedProgram(null)} aria-label="Close">×</button></div>
          {selectedProgram.beneficiaries.length > 0
            ? <div className="program-beneficiaries">{selectedProgram.beneficiaries.map((person) => <div key={person.id}><span>{person.full_name}</span><small>{person.milestones} milestones · {person.completed_milestones} completed</small><span className={`status ${person.status}`}>{person.status}</span></div>)}</div>
            : <p className="profile-empty">No beneficiaries are enrolled in this program yet.</p>}
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setSelectedProgram(null)}>Close</button></div>
        </section>
      </div>}
      {programDetails && <div className="modal-backdrop" role="presentation" onMouseDown={() => setProgramDetails(null)}>
        <section className="modal program-details-modal" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-header">
            <div><h2>{programDetails.name}</h2><p>{programDetails.description || 'Program details'}</p></div>
            <button type="button" onClick={() => setProgramDetails(null)} aria-label="Close">×</button>
          </div>
          {editingProgramDates
            ? <form id="program-date-edit-form" className="program-date-range program-date-edit-form" onSubmit={saveProgramDates}>
              <label>Program start date<input required type="date" value={programDateForm.start_date} onChange={(event) => setProgramDateForm({ ...programDateForm, start_date: event.target.value })} /></label>
              <label>Program end date<input type="date" value={programDateForm.end_date} onChange={(event) => setProgramDateForm({ ...programDateForm, end_date: event.target.value })} /></label>
              <p className="program-date-edit-help">An end date in the past blocks new enrollments and automatically completes active enrollments.</p>
              {programDateError && <p className="program-date-edit-error" role="alert">{programDateError}</p>}
            </form>
            : <div className="program-date-range" aria-label="Program dates">
              <div><span>Program start date</span><strong>{formatDate(programDetails.start_date)}</strong></div>
              <div><span>Program end date</span><strong>{formatDate(programDetails.end_date)}</strong></div>
            </div>}
          <dl className="program-detail-grid">
            <div><dt>Program code</dt><dd>{programDetails.program_code || 'Not provided'}</dd></div>
            <div><dt>Status</dt><dd><span className={`status ${getProgramStatusClass(programDetails)}`}><i />{getProgramStatusLabel(programDetails)}</span></dd></div>
            <div><dt>Location</dt><dd>{programDetails.location || 'Not provided'}</dd></div>
            <div><dt>Capacity</dt><dd>{programDetails.capacity ?? 'Not limited'}</dd></div>
            <div><dt>Coordinator</dt><dd>{programDetails.coordinator || 'Not provided'}</dd></div>
            <div><dt>Enrolled beneficiaries</dt><dd>{programDetails.beneficiary_count || 0}</dd></div>
          </dl>
          <section className="program-eligibility-details">
            <h3>Eligibility criteria</h3>
            {Object.keys(programDetails.eligibility_rules || {}).length > 0
              ? <dl className="program-detail-grid">
                {Object.entries(programDetails.eligibility_rules).map(([key, value]) => {
                  const displayValue = key === 'previous_program_id'
                    ? programs.find((program) => program.id === value)?.name || value
                    : Array.isArray(value) ? value.join(', ') : String(value)
                  return <div key={key}><dt>{eligibilityRuleLabels[key] || key}</dt><dd>{displayValue}</dd></div>
                })}
              </dl>
              : <p className="profile-empty">No eligibility criteria configured.</p>}
          </section>
          {editingProgramDates
            ? <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => { setEditingProgramDates(false); setProgramDateError('') }}>Cancel</button>
              <button type="submit" form="program-date-edit-form" className="primary-button" disabled={savingProgramDates}>{savingProgramDates ? 'Saving...' : 'Save dates'}</button>
            </div>
            : <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={editProgramDates}>Edit dates</button>
              <button type="button" className="secondary-button" onClick={() => setProgramDetails(null)}>Close</button>
            </div>}
        </section>
      </div>}
    </div>
  )
}

export default App
