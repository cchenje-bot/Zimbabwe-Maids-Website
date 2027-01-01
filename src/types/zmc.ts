import {Timestamp} from 'firebase/firestore';

export type UserRole =
  | 'super_admin'
  | 'recruitment_admin'
  | 'finance_admin'
  | 'employer'
  | 'employee'
  | 'service_provider';

export type SubscriptionStatus = 'none' | 'pending' | 'active' | 'expired' | 'suspended';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  accountCode?: string;
  phone?: string;
  city?: string;
  suburb?: string;
  verified?: boolean;
  employerSubStatus?: SubscriptionStatus;
  employerSubExpiresAt?: Timestamp | null;
  employeeFeaturedStatus?: SubscriptionStatus;
  employeeFeaturedExpiresAt?: Timestamp | null;
  serviceContactSubStatus?: SubscriptionStatus;
  serviceContactSubExpiresAt?: Timestamp | null;
  applicationCredits?: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type AvailabilityStatus =
  | 'Available immediately'
  | 'Available from a specified date'
  | 'Currently employed'
  | 'Temporarily unavailable'
  | 'Under placement process'
  | 'Successfully placed';

export type VerificationStatus =
  | 'Unverified'
  | 'Phone Verified'
  | 'ID Verified'
  | 'Reference Checked'
  | 'Documents Verified'
  | 'Fully Verified';

export interface EmployeePublic {
  id: string;
  ownerUid: string;
  employeeCode: string;
  displayName: string;
  age: number;
  gender?: 'Female' | 'Male' | 'Other';
  city: string;
  suburb: string;
  category: string;
  experienceYears: number;
  preferredSalaryMin?: number;
  preferredSalaryMax?: number;
  minAcceptableSalary?: number;
  arrangement?: string;
  accommodation?: string;
  availabilityStatus: AvailabilityStatus;
  earliestStartDate?: string;
  preferredOffDays?: string;
  skills?: string;
  languages?: string;
  qualifications?: string;
  bio?: string;
  photoUrl?: string;
  verificationStatus: VerificationStatus;
  isFeatured: boolean;
  ratingAvg?: number;
  reviewCount?: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface EmployeeContactPrivate {
  id: string;
  ownerUid: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  whatsapp: string;
  alternativeContact?: string;
  residentialAddress?: string;
  nationalIdMasked?: string;
  maritalStatus?: string;
  previousEmployer?: string;
  referencesText?: string;
  documentsSummary?: string;
  updatedAt?: Timestamp | string;
}

export interface Employer {
  id: string;
  ownerUid: string;
  clientCode: string;
  fullName: string;
  companyOrHousehold?: string;
  category: 'Individual household' | 'Company' | 'Hotel' | 'Lodge' | 'Organisation';
  phone?: string;
  whatsapp?: string;
  email?: string;
  city: string;
  suburb: string;
  physicalAddress?: string;
  preferredContact?: 'Phone' | 'WhatsApp' | 'Email';
  verified?: boolean;
  ratingAvg?: number;
  reviewCount?: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type JobStatus =
  | 'Pending approval'
  | 'Active'
  | 'Applications received'
  | 'Under recruitment'
  | 'Filled'
  | 'Expired'
  | 'Cancelled';

export interface Job {
  id: string;
  ownerUid: string;
  jobCode: string;
  employerName: string;
  title: string;
  city: string;
  suburb: string;
  category: string;
  employmentType: string;
  accommodationType: string;
  workersRequired?: number;
  preferredAgeRange?: string;
  salaryMin: number;
  salaryMax?: number;
  bedrooms?: number;
  adults?: number;
  children?: number;
  workingHours?: string;
  offDays?: string;
  skillsRequired?: string;
  experienceRequired?: string;
  startDate?: string;
  instructions?: string;
  status: JobStatus;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type ApplicationStatus =
  | 'Submitted'
  | 'Received'
  | 'Under review'
  | 'Shortlisted'
  | 'Interview scheduled'
  | 'Selected'
  | 'Rejected'
  | 'Withdrawn'
  | 'Successfully placed';

export interface Application {
  id: string;
  jobId: string;
  jobTitle: string;
  employerUid: string;
  employeeUid: string;
  employeeCode?: string;
  employeeName: string;
  message: string;
  feeAmount: number;
  paymentStatus: 'pending' | 'paid' | 'waived';
  paymentRef?: string;
  status: ApplicationStatus;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type PlacementStatus =
  | 'Pending payment'
  | 'Partially paid'
  | 'Paid'
  | 'Completed'
  | 'Replacement requested'
  | 'Cancelled';

export interface Placement {
  id: string;
  placementCode: string;
  employeeCode?: string;
  employeeName: string;
  employerName: string;
  jobCategory: string;
  placementDate?: string;
  startDate?: string;
  monthlySalary: number;
  feePercent: number;
  totalFee: number;
  amountPaid: number;
  balance: number;
  paymentDeadline?: string;
  guaranteeExpiryDate?: string;
  officerName?: string;
  employerViewFeeDeducted?: number;
  employeeFeePercent?: number;
  employeeFeeAmount?: number;
  status: PlacementStatus;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type FollowUpStatus =
  | 'Pending'
  | 'Completed'
  | 'Employer unavailable'
  | 'Employee unavailable'
  | 'Problem reported'
  | 'Escalated'
  | 'Resolved';

export interface FollowUp {
  id: string;
  placementId?: string;
  placementCode: string;
  employeeName: string;
  employerName: string;
  followUpDate: string;
  nextFollowUpDate?: string;
  contactPerson?: string;
  method: 'Phone' | 'WhatsApp' | 'Email' | 'Site Visit';
  feedback?: string;
  challenges?: string;
  actionRequired?: string;
  status: FollowUpStatus;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type ReplacementStatus =
  | 'New request'
  | 'Under investigation'
  | 'Approved'
  | 'Candidate search'
  | 'Replacement available'
  | 'Completed'
  | 'Refund requested'
  | 'Closed';

export interface Replacement {
  id: string;
  placementCode: string;
  originalEmployeeName: string;
  employerName: string;
  complaintDate: string;
  reason: string;
  guaranteePeriodDays?: number;
  replacementEmployeeName?: string;
  refundStatus?: 'None' | 'Requested' | 'Approved' | 'Refunded' | 'Declined';
  status: ReplacementStatus;
  notes?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type PaymentCategory =
  | 'Employee subscription'
  | 'Employer subscription'
  | 'Job application'
  | 'Placement fee'
  | 'Home services booking'
  | 'Other income'
  | 'Refund';

export type PaymentGateway =
  | 'Paynow Zimbabwe'
  | 'EcoCash'
  | 'InnBucks'
  | 'Payoneer'
  | 'Bank Transfer'
  | 'Cash / Office';

export interface TransactionRecord {
  id: string;
  txCode: string;
  ownerUid: string;
  customerName: string;
  customerId?: string;
  category: PaymentCategory;
  amount: number;
  currency: string;
  gateway: PaymentGateway;
  reference?: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  relatedEntityId?: string;
  receiptNumber?: string;
  recordedBy?: string;
  notes?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ReviewRecord {
  id: string;
  targetType: 'employee' | 'employer' | 'service_provider';
  targetId: string;
  targetName: string;
  reviewerUid: string;
  reviewerName: string;
  overallRating: number;
  comment: string;
  status: 'published' | 'flagged' | 'hidden';
  createdAt?: Timestamp | string;
}

export type ServiceSupplierType = 'Individual' | 'Company';
export type ServiceVerificationStatus =
  | 'Pending Verification'
  | 'Documents Under Review'
  | 'Verified & Traceable'
  | 'Rejected';

export interface ServiceProvider {
  id: string;
  ownerUid: string;
  providerCode: string;
  businessName: string;
  ownerName?: string;
  supplierType?: ServiceSupplierType;
  category: string;
  city: string;
  suburb: string;
  basePrice: number;
  unit: string;
  description?: string;
  availability?: string;
  portfolioSummary?: string;
  portfolioUrl?: string;
  verificationStatus?: ServiceVerificationStatus;
  idSubmitted?: boolean;
  policeClearanceSubmitted?: boolean;
  companyProfileSubmitted?: boolean;
  certificateOfIncSubmitted?: boolean;
  portfolioSubmitted?: boolean;
  idVerified?: boolean;
  policeClearanceVerified?: boolean;
  companyProfileVerified?: boolean;
  certificateOfIncVerified?: boolean;
  portfolioVerified?: boolean;
  verified: boolean;
  ratingAvg?: number;
  reviewCount?: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface ServiceProviderContactPrivate {
  id: string;
  ownerUid: string;
  providerCode: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  email?: string;
  physicalAddress?: string;
  updatedAt?: Timestamp | string;
}

export interface ServiceProviderDocsPrivate {
  id: string;
  ownerUid: string;
  providerCode: string;
  supplierType: ServiceSupplierType;
  nationalIdNumber?: string;
  idDocUrl?: string;
  policeClearanceRef?: string;
  policeDocUrl?: string;
  companyProfileSummary?: string;
  companyProfileUrl?: string;
  certificateOfIncRef?: string;
  certificateOfIncUrl?: string;
  portfolioSummary?: string;
  portfolioUrl?: string;
  portfolioDocUrl?: string;
  adminReviewNotes?: string;
  updatedAt?: Timestamp | string;
}

export interface ServiceBooking {
  id: string;
  bookingCode: string;
  providerId: string;
  providerName: string;
  providerOwnerUid?: string;
  customerUid: string;
  customerName: string;
  customerPhone?: string;
  serviceCategory: string;
  location: string;
  preferredDate: string;
  notes?: string;
  quotedPrice?: number;
  commissionPercent?: number;
  minFeeAmount?: number;
  commissionAmount?: number;
  status: 'Quote requested' | 'Quoted' | 'Booked' | 'In progress' | 'Completed' | 'Cancelled';
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface SystemSettings {
  employeeSubPrice: number;
  employerSubPrice: number;
  placementFeePercent: number;
  employeePlacementFeePercent: number;
  jobApplicationFee: number;
  applicationPackagePrice: number;
  applicationPackageCount: number;
  homeServiceCommissionPercent: number;
  homeServiceMinJobFee: number;
  homeServiceDayPassPrice: number;
  homeServiceMonthPassPrice: number;
  jobAdFee: number;
  subscriptionDays: number;
  guaranteePeriodDays: number;
  currency: string;
  updatedBy?: string;
  updatedAt?: Timestamp | string;
}

export interface AuditLog {
  id: string;
  changedByUid: string;
  changedByEmail: string;
  action: string;
  settingKey?: string;
  oldValue?: string;
  newValue?: string;
  createdAt?: Timestamp | string;
}

export interface GatewayStatus {
  id: string;
  name: string;
  supportedMethods: string[];
  configured: boolean;
  source?: 'env' | 'admin' | 'none';
  currency: string;
  note: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  adminRole: 'super_admin' | 'recruitment_admin' | 'finance_admin';
  createdAt?: Timestamp | string;
}

export interface CommsTemplates {
  employerRenewal: string;
  employeeRenewal: string;
  placementBalance: string;
  interviewInvite: string;
  followUpCheckIn: string;
  updatedBy?: string;
  updatedAt?: Timestamp | string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  audience: 'All users' | 'Employers' | 'Job seekers' | 'Service providers';
  tone: 'info' | 'success' | 'warning';
  active: boolean;
  createdBy?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface AiSettings {
  enabled: boolean;
  briefEnabled: boolean;
  screeningAssistEnabled: boolean;
  copyAssistEnabled: boolean;
  model: 'gemini-helium' | 'gemini-3.5-flash-lite';
  tone: 'executive' | 'concise' | 'detailed';
  customInstructions?: string;
  updatedBy?: string;
  updatedAt?: Timestamp | string;
}

export interface CategoriesSettings {
  domesticCategories: string[];
  homeServiceCategories: string[];
  updatedBy?: string;
  updatedAt?: Timestamp | string;
}

export interface CmsSettings {
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  howItWorksSubtitle?: string;
  aboutHeading: string;
  aboutParagraph1: string;
  aboutParagraph2: string;
  contactAddress: string;
  contactEmail: string;
  contactHours: string;
  contactWhatsAppNote?: string;
  footerTagline?: string;
  updatedBy?: string;
  updatedAt?: Timestamp | string;
}

export interface AdBanner {
  id: string;
  title: string;
  description?: string;
  sponsor: string;
  slot: 'homepage_banner' | 'workers_top' | 'jobs_top' | 'services_top';
  ctaLabel: string;
  targetUrl: string;
  pricePaid?: number;
  active: boolean;
  expiresAt?: string;
  createdBy?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}
