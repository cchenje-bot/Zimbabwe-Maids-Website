import {useState} from 'react';
import {Database} from 'lucide-react';
import {doc, serverTimestamp, setDoc, writeBatch} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {DEFAULT_PRICING, ZMC_IMAGES} from '../lib/constants';

export function SeedSampleButton({onComplete}: {onComplete: () => void}) {
  const {firebaseUser, isSuperAdmin} = useAuth();
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  if (!isSuperAdmin || !firebaseUser) return null;

  const handleSeed = async () => {
    setBusy(true);
    setDoneMsg('');
    try {
      await setDoc(doc(db, 'settings', 'pricing'), {
        ...DEFAULT_PRICING,
        updatedBy: firebaseUser.email || 'admin',
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      const uid = firebaseUser.uid;

      const sampleWorkers = [
        {
          id: 'zmc-sample-emp-1',
          employeeCode: 'ZMC-EMP-1001',
          displayName: 'Jane M.',
          fullName: 'Jane Moyo',
          age: 27,
          gender: 'Female',
          city: 'Harare',
          suburb: 'Waterfalls',
          category: 'Housekeepers',
          experienceYears: 4,
          preferredSalaryMin: 150,
          preferredSalaryMax: 180,
          arrangement: 'Full-time',
          accommodation: 'Stay-in / Live-in',
          availabilityStatus: 'Available immediately',
          skills: 'Deep cleaning, laundry, ironing, family meals',
          languages: 'English, Shona',
          qualifications: 'Domestic Management Certificate',
          bio: 'Dependable housekeeper with 4 years of household experience in Waterfalls and Avondale.',
          photoUrl: ZMC_IMAGES.housekeeper,
          verificationStatus: 'Fully Verified',
          isFeatured: true,
          ratingAvg: 4.8,
          reviewCount: 6,
          phone: '+263 77 201 1001',
          whatsapp: '+263 77 201 1001',
          referencesText: 'Mrs. Chikwanda (Avondale) — verified phone reference.',
        },
        {
          id: 'zmc-sample-emp-2',
          employeeCode: 'ZMC-EMP-1002',
          displayName: 'Rumbidzai N.',
          fullName: 'Rumbidzai Ncube',
          age: 31,
          gender: 'Female',
          city: 'Harare',
          suburb: 'Borrowdale',
          category: 'Nannies',
          experienceYears: 6,
          preferredSalaryMin: 200,
          preferredSalaryMax: 250,
          arrangement: 'Full-time',
          accommodation: 'Stay-in / Live-in',
          availabilityStatus: 'Available immediately',
          skills: 'Newborn & infant care, toddler routines, basic first aid',
          languages: 'English, Shona, Ndebele',
          qualifications: 'Early Childhood Care & First Aid',
          bio: 'Calm, experienced nanny specializing in newborn and school-run care.',
          photoUrl: ZMC_IMAGES.nanny,
          verificationStatus: 'Reference Checked',
          isFeatured: true,
          ratingAvg: 4.9,
          reviewCount: 9,
          phone: '+263 77 201 1002',
          whatsapp: '+263 77 201 1002',
          referencesText: 'Dr. & Mrs. Dube (Borrowdale) — 3 years employed.',
        },
        {
          id: 'zmc-sample-emp-3',
          employeeCode: 'ZMC-EMP-1003',
          displayName: 'Tendai C.',
          fullName: 'Tendai Chigwada',
          age: 35,
          gender: 'Male',
          city: 'Bulawayo',
          suburb: 'Hillside',
          category: 'Chefs',
          experienceYears: 8,
          preferredSalaryMin: 300,
          preferredSalaryMax: 400,
          arrangement: 'Full-time',
          accommodation: 'Stay-out / Live-out',
          availabilityStatus: 'Available from a specified date',
          skills: 'Family meal prep, hospitality catering, baking, hygiene control',
          languages: 'English, Ndebele, Shona',
          qualifications: 'Culinary Arts Diploma',
          bio: 'Former lodge chef available for private households, corporate canteens, or boutique lodges.',
          photoUrl: ZMC_IMAGES.chef,
          verificationStatus: 'ID Verified',
          isFeatured: true,
          ratingAvg: 4.7,
          reviewCount: 4,
          phone: '+263 77 201 1003',
          whatsapp: '+263 77 201 1003',
          referencesText: 'Matobo Hills Lodge Manager — verified.',
        },
        {
          id: 'zmc-sample-emp-4',
          employeeCode: 'ZMC-EMP-1004',
          displayName: 'Farai K.',
          fullName: 'Farai Khumalo',
          age: 33,
          gender: 'Male',
          city: 'Harare',
          suburb: 'Mt Pleasant',
          category: 'Gardeners',
          experienceYears: 5,
          preferredSalaryMin: 140,
          preferredSalaryMax: 180,
          arrangement: 'Full-time',
          accommodation: 'Stay-out / Live-out',
          availabilityStatus: 'Available immediately',
          skills: 'Lawn maintenance, irrigation, hedging, pool skimming',
          languages: 'English, Shona',
          qualifications: 'Horticulture Short Course',
          bio: 'Reliable gardener keeping suburban yards, vegetable beds, and pools immaculate.',
          photoUrl: ZMC_IMAGES.gardener,
          verificationStatus: 'Documents Verified',
          isFeatured: false,
          ratingAvg: 4.6,
          reviewCount: 3,
          phone: '+263 77 201 1004',
          whatsapp: '+263 77 201 1004',
          referencesText: 'Mr. Sibanda (Mt Pleasant) — verified.',
        },
      ];

      for (const w of sampleWorkers) {
        const {fullName, phone, whatsapp, referencesText, ...pub} = w;
        batch.set(doc(db, 'employees', w.id), {
          ...pub,
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'employeeContacts', w.id), {
          ownerUid: uid,
          employeeCode: w.employeeCode,
          fullName,
          phone,
          whatsapp,
          residentialAddress: `${w.suburb}, ${w.city}`,
          nationalIdMasked: '63-*****-A-**',
          referencesText,
          documentsSummary: 'National ID copy, reference letter, passport photo on file',
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'jobs', 'zmc-sample-job-1'), {
        ownerUid: uid,
        jobCode: 'JOB-101',
        employerName: 'Borrowdale Family Residence',
        title: 'Live-In Housekeeper & Childminder',
        city: 'Harare',
        suburb: 'Borrowdale',
        category: 'Housekeepers',
        employmentType: 'Full-time',
        accommodationType: 'Stay-in / Live-in',
        workersRequired: 1,
        preferredAgeRange: '26–42',
        salaryMin: 180,
        salaryMax: 220,
        bedrooms: 4,
        adults: 2,
        children: 2,
        workingHours: '07:00 – 17:30',
        offDays: 'Sundays',
        skillsRequired: 'Housekeeping, meal prep, school-age childcare, strong English',
        experienceRequired: '3+ years',
        startDate: '2027-02-01',
        instructions: 'Separate neat cottage provided. Verifiable references required.',
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'serviceProviders', 'zmc-sample-svc-1'), {
        ownerUid: uid,
        providerCode: 'ZMC-PRO-101',
        businessName: 'SparkleHome Deep Cleaners',
        ownerName: 'Chipo Gumbo',
        category: 'Deep cleaning',
        city: 'Harare',
        suburb: 'Avondale',
        basePrice: 45,
        unit: 'per visit',
        description: 'Move-in/move-out deep cleaning, kitchen degreasing, upholstery & carpet care.',
        availability: 'Mon – Sat',
        verified: true,
        ratingAvg: 4.9,
        reviewCount: 14,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'reviews', 'zmc-sample-rev-1'), {
        targetType: 'employee',
        targetId: 'zmc-sample-emp-1',
        targetName: 'Jane M.',
        reviewerUid: uid,
        reviewerName: 'Tatenda Chikwanda',
        overallRating: 5,
        comment:
          'Jane has been punctual, thorough, and trustworthy in our home. The follow-up call from Zimbabwe Maids Centre made onboarding easy.',
        status: 'published',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setDoneMsg('Starter marketplace records saved to Firestore.');
      onComplete();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch-seed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={handleSeed}
        className="inline-flex items-center gap-2 rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2 text-xs font-semibold text-zmc-ink hover:border-zmc-orange disabled:opacity-60 cursor-pointer"
      >
        <Database className="h-3.5 w-3.5 text-zmc-orange" />
        {busy ? 'Loading Starter Data...' : 'Load Sample Marketplace Listings'}
      </button>
      {doneMsg && <span className="text-xs font-medium text-zmc-green">{doneMsg}</span>}
    </div>
  );
}
