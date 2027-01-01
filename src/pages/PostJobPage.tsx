import {useState, type FormEvent} from 'react';
import {CheckCircle2} from 'lucide-react';
import {addDoc, collection, serverTimestamp} from 'firebase/firestore';
import {db, formatCode, handleFirestoreError, OperationType} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {
  ACCOMMODATION_TYPES,
  EMPLOYMENT_TYPES,
  formatMoney,
  JOB_CATEGORIES,
  ZIMBABWE_CITIES,
} from '../lib/constants';
import type {AppRoute} from '../components/Navbar';

interface PostJobPageProps {
  onOpenAuth: (role?: 'employer' | 'employee' | 'service_provider') => void;
  onNavigate: (route: AppRoute) => void;
}

export function PostJobPage({onOpenAuth, onNavigate}: PostJobPageProps) {
  const {firebaseUser, profile, settings} = useAuth();
  const [title, setTitle] = useState('');
  const [employerName, setEmployerName] = useState(profile?.displayName || '');
  const [city, setCity] = useState(profile?.city || 'Harare');
  const [suburb, setSuburb] = useState(profile?.suburb || '');
  const [category, setCategory] = useState('Maids');
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [accommodationType, setAccommodationType] = useState('Stay-in / Live-in');
  const [workersRequired, setWorkersRequired] = useState(1);
  const [preferredAgeRange, setPreferredAgeRange] = useState('25–40');
  const [salaryMin, setSalaryMin] = useState(150);
  const [salaryMax, setSalaryMax] = useState(200);
  const [bedrooms, setBedrooms] = useState(3);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(2);
  const [workingHours, setWorkingHours] = useState('07:30 – 17:00');
  const [offDays, setOffDays] = useState('Sundays');
  const [skillsRequired, setSkillsRequired] = useState('');
  const [experienceRequired, setExperienceRequired] = useState('2+ years');
  const [startDate, setStartDate] = useState('');
  const [instructions, setInstructions] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [createdCode, setCreatedCode] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) {
      onOpenAuth('employer');
      return;
    }
    if (!title.trim() || !suburb.trim()) {
      setError('Please enter a job title and suburb.');
      return;
    }
    setSubmitting(true);
    setError('');
    const jobCode = formatCode('JOB');
    try {
      await addDoc(collection(db, 'jobs'), {
        ownerUid: firebaseUser.uid,
        jobCode,
        employerName: (employerName || profile.displayName).trim().slice(0, 120),
        title: title.trim().slice(0, 140),
        city,
        suburb: suburb.trim().slice(0, 80),
        category,
        employmentType,
        accommodationType,
        workersRequired: Number(workersRequired) || 1,
        preferredAgeRange: preferredAgeRange.slice(0, 40),
        salaryMin: Number(salaryMin) || 0,
        salaryMax: Number(salaryMax) || Number(salaryMin) || 0,
        bedrooms: Number(bedrooms) || 0,
        adults: Number(adults) || 0,
        children: Number(children) || 0,
        workingHours: workingHours.slice(0, 80),
        offDays: offDays.slice(0, 80),
        skillsRequired: skillsRequired.slice(0, 400),
        experienceRequired: experienceRequired.slice(0, 120),
        startDate: startDate.slice(0, 30),
        instructions: instructions.slice(0, 800),
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCreatedCode(jobCode);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'jobs');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdCode) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16">
        <div className="rounded-xl border border-zmc-green/30 bg-zmc-green-soft p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-zmc-green" />
          <h1 className="mt-3 font-display text-2xl font-bold text-zmc-ink">
            Vacancy Posted ({createdCode})
          </h1>
          <p className="mt-2 text-sm text-zmc-ink-secondary">
            Your job advertisement is live on the Find Jobs board. Manage applications from your
            dashboard.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="rounded-lg bg-zmc-ink px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              View Job Board
            </button>
            <button
              type="button"
              onClick={() => setCreatedCode('')}
              className="rounded-lg border border-zmc-line bg-zmc-surface px-5 py-2.5 text-sm font-semibold text-zmc-ink cursor-pointer"
            >
              Post Another Job
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-zmc-line pb-6">
        <h1 className="font-display text-3xl font-bold text-zmc-ink">Post a Domestic Job</h1>
        <p className="mt-1 text-sm text-zmc-ink-muted">
          Reach screened maids, nannies, housekeepers, cooks, caregivers, and gardeners nationwide.
          Current job advertisement fee:{' '}
          <strong className="font-mono text-zmc-ink">
            {settings.jobAdFee === 0
              ? 'Free'
              : formatMoney(settings.jobAdFee, settings.currency)}
          </strong>
          .
        </p>
      </div>

      {!firebaseUser ? (
        <div className="mt-8 rounded-xl border border-zmc-line bg-zmc-canvas p-8 text-center">
          <p className="text-sm text-zmc-ink-secondary">
            Sign in or register as an Employer / Client to post and manage your job vacancies.
          </p>
          <button
            type="button"
            onClick={() => onOpenAuth('employer')}
            className="mt-4 rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
          >
            Sign In / Register as Employer
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="job-title" className="block text-sm font-medium text-zmc-ink">
                Vacancy Title
              </label>
              <input
                id="job-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Experienced Stay-In Housekeeper & Nanny"
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="job-employer" className="block text-sm font-medium text-zmc-ink">
                Household / Company Name
              </label>
              <input
                id="job-employer"
                required
                value={employerName}
                onChange={(e) => setEmployerName(e.target.value)}
                placeholder="e.g. Moyo Family Household"
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="job-category" className="block text-sm font-medium text-zmc-ink">
                Job Category
              </label>
              <select
                id="job-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2.5 text-sm"
              >
                {JOB_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="job-city" className="block text-sm font-medium text-zmc-ink">
                City
              </label>
              <select
                id="job-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2.5 text-sm"
              >
                {ZIMBABWE_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="job-suburb" className="block text-sm font-medium text-zmc-ink">
                Suburb
              </label>
              <input
                id="job-suburb"
                required
                value={suburb}
                onChange={(e) => setSuburb(e.target.value)}
                placeholder="e.g. Borrowdale"
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="job-type" className="block text-sm font-medium text-zmc-ink">
                Employment Type
              </label>
              <select
                id="job-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2.5 text-sm"
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="job-acc" className="block text-sm font-medium text-zmc-ink">
                Accommodation
              </label>
              <select
                id="job-acc"
                value={accommodationType}
                onChange={(e) => setAccommodationType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2.5 text-sm"
              >
                {ACCOMMODATION_TYPES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="job-sal-min" className="block text-sm font-medium text-zmc-ink">
                Monthly Salary Min (USD)
              </label>
              <input
                id="job-sal-min"
                type="number"
                min={0}
                value={salaryMin}
                onChange={(e) => setSalaryMin(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="job-sal-max" className="block text-sm font-medium text-zmc-ink">
                Monthly Salary Max (USD)
              </label>
              <input
                id="job-sal-max"
                type="number"
                min={0}
                value={salaryMax}
                onChange={(e) => setSalaryMax(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-xl border border-zmc-line bg-zmc-canvas p-4 sm:grid-cols-4">
            <div>
              <label htmlFor="job-workers" className="block text-xs font-medium text-zmc-ink-secondary">
                Workers Needed
              </label>
              <input
                id="job-workers"
                type="number"
                min={1}
                value={workersRequired}
                onChange={(e) => setWorkersRequired(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-beds" className="block text-xs font-medium text-zmc-ink-secondary">
                Bedrooms
              </label>
              <input
                id="job-beds"
                type="number"
                min={0}
                value={bedrooms}
                onChange={(e) => setBedrooms(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-adults" className="block text-xs font-medium text-zmc-ink-secondary">
                Adults
              </label>
              <input
                id="job-adults"
                type="number"
                min={0}
                value={adults}
                onChange={(e) => setAdults(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-children" className="block text-xs font-medium text-zmc-ink-secondary">
                Children
              </label>
              <input
                id="job-children"
                type="number"
                min={0}
                value={children}
                onChange={(e) => setChildren(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="job-hours" className="block text-sm font-medium text-zmc-ink">
                Working Hours
              </label>
              <input
                id="job-hours"
                value={workingHours}
                onChange={(e) => setWorkingHours(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-off" className="block text-sm font-medium text-zmc-ink">
                Off Days
              </label>
              <input
                id="job-off"
                value={offDays}
                onChange={(e) => setOffDays(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-age" className="block text-sm font-medium text-zmc-ink">
                Preferred Age Range
              </label>
              <input
                id="job-age"
                value={preferredAgeRange}
                onChange={(e) => setPreferredAgeRange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-start" className="block text-sm font-medium text-zmc-ink">
                Start Date
              </label>
              <input
                id="job-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-exp" className="block text-sm font-medium text-zmc-ink">
                Experience Required
              </label>
              <input
                id="job-exp"
                value={experienceRequired}
                onChange={(e) => setExperienceRequired(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="job-skills" className="block text-sm font-medium text-zmc-ink">
                Skills Required
              </label>
              <input
                id="job-skills"
                value={skillsRequired}
                onChange={(e) => setSkillsRequired(e.target.value)}
                placeholder="e.g. Cooking, ironing, infant care, English"
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="job-notes" className="block text-sm font-medium text-zmc-ink">
                Additional Instructions
              </label>
              <textarea
                id="job-notes"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Describe accommodation details, pets, duties, or interview preferences..."
                className="mt-1 w-full rounded-lg border border-zmc-line p-3 text-sm"
              />
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-12 w-full items-center justify-center rounded-lg bg-zmc-orange px-6 py-3 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Publishing Vacancy...' : 'Publish Job Advertisement'}
          </button>
        </form>
      )}
    </main>
  );
}
