import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, ChevronLeft, ChevronRight, Info, FileSpreadsheet } from 'lucide-react';
import api from '../../services/api';
import SearchableDropdown from '../common/SearchableDropdown';

function InfoTooltip({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex items-center ml-1.5 align-middle">
      <button
        type="button"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShow(!show); }}
        className="text-text-muted hover:text-primary-500 focus:outline-none transition-colors"
        aria-label="Information"
      >
        <Info size={13} />
      </button>
      {show && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-56 p-2 bg-slate-900 text-white text-[11px] rounded-lg shadow-xl border border-slate-700 pointer-events-none leading-relaxed text-left normal-case font-normal animate-in fade-in zoom-in-95 duration-150">
          {text}
          <span className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-slate-900" />
        </span>
      )}
    </span>
  );
}

const schema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email address').optional().or(z.literal('')),
  phone: z.string().optional(),
  employeeCode: z.string().optional(),
  userId: z.string().min(1, 'User account is required. Please select an account.'),
  roleId: z.string().optional(),

  primaryCompanyId: z.string().min(1, 'Company is required'),
  officeId: z.string().min(1, 'Office is required'),
  departmentId: z.string().optional(),
  designationId: z.string().optional(),
  shiftId: z.string().optional(),
  holidayGroupId: z.string().optional(),
  reportingManagerId: z.string().optional(),
  allowMultipleCheckIn: z.boolean().default(true),
  allowRemoteCheckIn: z.boolean().default(false),

  aadharNumber: z.string().optional().or(z.literal('')).refine(
    (val) => !val || /^\d{12}$/.test(val.replace(/\s+/g, '')),
    { message: 'Aadhaar must be exactly 12 digits (e.g. 123456789012)' }
  ),
  panNumber: z.string().optional().or(z.literal('')).refine(
    (val) => !val || /^[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}$/.test(val.trim()),
    { message: 'Invalid PAN format. Must be 5 letters, 4 numbers, 1 letter (e.g. ABCDE1234F)' }
  ),
  bankName: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  bankIfsc: z.string().optional().or(z.literal('')).refine(
    (val) => !val || /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(val.trim()),
    { message: 'Invalid IFSC format. Must be 4 letters, 0, 6 characters (e.g. HDFC0001234)' }
  ),
  perKmRate: z.string().optional(),
  pfEligible: z.boolean().default(true),
  esiEligible: z.boolean().default(true),
  pfPercentage: z.string().optional(),
  esiPercentage: z.string().optional(),
  pfNumber: z.string().optional(),
  esiNumber: z.string().optional(),
  salaryBasis: z.enum(['GROSS', 'CTC', 'BASIC']).default('GROSS'),
  ignoreAttendance: z.boolean().default(false),
});

type FormData = z.infer<typeof schema>;

const steps = [
  { id: 'basic', title: 'Basic Info' },
  { id: 'org', title: 'Organization' },
  { id: 'finance', title: 'Identity & Finance' },
  { id: 'docs', title: 'Documents' }
];

export default function OnboardingWizardModal({
  onClose,
  onSuccess,
  onOpenImport
}: {
  onClose: () => void;
  onSuccess: () => void;
  onOpenImport?: () => void;
}) {
  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [documents, setDocuments] = useState<File[]>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [pfFormFile, setPfFormFile] = useState<File | null>(null);
  const [esiFormFile, setEsiFormFile] = useState<File | null>(null);

  const [companies, setCompanies] = useState<any[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [holidayGroups, setHolidayGroups] = useState<any[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);

  const { register, handleSubmit, watch, trigger, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema) as any,
    defaultValues: { allowMultipleCheckIn: true, allowRemoteCheckIn: false, pfEligible: true, esiEligible: true, salaryBasis: 'GROSS', ignoreAttendance: false },
    mode: 'onChange'
  });

  // Clear any stale draft immediately on mount so previous failed attempts don't cause "Already Exists"
  useEffect(() => {
    localStorage.removeItem('hrms_employee_onboarding_draft');
  }, []);

  const companyId = watch('primaryCompanyId');
  const officeId = watch('officeId');
  const userId = watch('userId');
  const roleId = watch('roleId');


  // No longer persisting draft to localStorage — it caused "Already Exists" on re-open

  useEffect(() => {
    api.get('/org/companies').then(res => setCompanies(res.data.data));
    api.get('/org/designations').then(res => setDesignations(res.data.data));
    api.get('/users?pageSize=1000').then(res => {
      const validUsers = (res.data.data || []).filter((u: any) => 
        !u.userRoles?.some((ur: any) => ur.role?.name === 'Super Admin' || ur.role?.name === 'SuperAdmin') &&
        (!u.employee || u.employee.status === 'EXITED' || u.employee.isActive === false) &&
        !u.email?.includes('#archived#')
      );
      setAllUsers(validUsers);
    });
    api.get('/roles').then(res => setRoles(res.data.data));
    api.get('/employees?pageSize=100').then(res => setAllEmployees(res.data.data || []));
  }, []);

  // Autofill role and details when user is selected
  useEffect(() => {
    if (userId) {
      const user = allUsers.find(u => u.id === userId);
      if (user) {
        if (!roleId && user.userRoles && user.userRoles.length > 0) {
          setValue('roleId', user.userRoles[0].roleId);
        }
        if (!watch('firstName') && user.firstName) setValue('firstName', user.firstName);
        if (!watch('lastName') && user.lastName) setValue('lastName', user.lastName);
        if (!watch('email') && user.email) setValue('email', user.email);
      }
    }
  }, [userId, roleId, allUsers, setValue, watch]);

  // Filter users based on role selection
  const displayedUsers = allUsers.filter(u => {
    if (!roleId) return true;
    return u.userRoles?.some((ur: any) => ur.roleId === roleId) || !u.userRoles || u.userRoles.length === 0;
  });

  useEffect(() => {
    if (companyId) {
      api.get(`/org/offices?companyId=${companyId}`).then(res => setOffices(res.data.data));
      api.get(`/attendance/shifts?companyId=${companyId}`).then(res => setShifts(res.data.data));
      api.get(`/org/holiday-groups?companyId=${companyId}`).then(res => setHolidayGroups(res.data.data));
      api.get(`/org/departments?companyId=${companyId}`).then(res => setDepartments(res.data.data));
    } else {
      setOffices([]); setShifts([]); setHolidayGroups([]); setDepartments([]);
    }
  }, [companyId]);

  useEffect(() => {
    if (companyId) {
      const params = new URLSearchParams({ companyId });
      if (officeId) params.append('officeId', officeId);
      api.get(`/org/departments?${params.toString()}`).then(res => setDepartments(res.data.data));
    }
  }, [officeId, companyId]);

  const stepFieldMap: Record<number, (keyof FormData)[]> = {
    0: ['firstName', 'lastName', 'email', 'phone', 'employeeCode', 'userId'],
    1: ['primaryCompanyId', 'officeId'],
    2: ['aadharNumber', 'panNumber', 'bankName', 'bankAccountNumber', 'bankIfsc', 'perKmRate', 'pfPercentage', 'esiPercentage'],
    3: []
  };

  const handleNext = async () => {
    setErrorMsg('');
    const fieldsToValidate = stepFieldMap[currentStep] || [];
    if (fieldsToValidate.length > 0) {
      const isValid = await trigger(fieldsToValidate as any);
      if (!isValid) {
        for (const f of fieldsToValidate) {
          if (errors[f]?.message) {
            setErrorMsg(errors[f]!.message as string);
            return;
          }
        }
        setErrorMsg(`Please complete all required fields in Step ${currentStep + 1} before proceeding.`);
        return;
      }
    }
    setErrorMsg('');
    setCurrentStep(prev => prev + 1);
  };

  const handlePrev = () => {
    setErrorMsg('');
    setCurrentStep(prev => prev - 1);
  };

  const onError = (formErrors: any) => {
    console.error('Validation errors on submit:', formErrors);
    const errorKeys = Object.keys(formErrors) as (keyof FormData)[];
    if (errorKeys.length === 0) return;

    for (let stepIdx = 0; stepIdx < steps.length; stepIdx++) {
      const fields = stepFieldMap[stepIdx] || [];
      const failingField = errorKeys.find(k => fields.includes(k));
      if (failingField) {
        setCurrentStep(stepIdx);
        const errMsg = formErrors[failingField]?.message || 'Please check this field';
        setErrorMsg(`Step ${stepIdx + 1} (${steps[stepIdx].title}): ${errMsg}`);
        return;
      }
    }

    const firstErr = Object.values(formErrors)[0] as any;
    setErrorMsg(firstErr?.message || 'Please fill all required fields correctly across all steps.');
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const payload = {
        ...data,
        panNumber: data.panNumber?.trim()?.toUpperCase() || undefined,
        aadharNumber: data.aadharNumber?.replace(/\s+/g, '') || undefined,
        bankIfsc: data.bankIfsc?.trim()?.toUpperCase() || undefined,
        pfNumber: data.pfNumber?.trim() || undefined,
        esiNumber: data.esiNumber?.trim() || undefined,
        perKmRate: data.perKmRate ? parseFloat(data.perKmRate) : undefined,
        pfPercentage: data.pfPercentage ? parseFloat(data.pfPercentage) : undefined,
        esiPercentage: data.esiPercentage ? parseFloat(data.esiPercentage) : undefined,
      };
      const res = await api.post('/employees', payload);
      const employeeId = res.data.data.id;

      // Upload profile picture if provided
      if (avatarFile) {
        try {
          const avatarData = new FormData();
          avatarData.append('avatar', avatarFile);
          await api.post(`/employees/${employeeId}/avatar`, avatarData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
        } catch (avatarErr) {
          console.error('Avatar upload failed', avatarErr);
        }
      }

      // Upload PF Form if provided
      if (pfFormFile) {
        try {
          const pfData = new FormData();
          pfData.append('file', pfFormFile);
          pfData.append('employeeId', employeeId);
          pfData.append('documentType', 'PF_FORM');
          await api.post('/documents', pfData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
        } catch (pfErr) {
          console.error('PF form upload failed', pfErr);
        }
      }

      // Upload ESI Form if provided
      if (esiFormFile) {
        try {
          const esiData = new FormData();
          esiData.append('file', esiFormFile);
          esiData.append('employeeId', employeeId);
          esiData.append('documentType', 'ESI_FORM');
          await api.post('/documents', esiData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });
        } catch (esiErr) {
          console.error('ESI form upload failed', esiErr);
        }
      }

      // Upload general documents if any
      if (documents.length > 0) {
        try {
          for (const file of documents) {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('employeeId', employeeId);
            formData.append('documentType', 'OTHER');
            await api.post('/documents', formData, {
              headers: { 'Content-Type': 'multipart/form-data' }
            });
          }
        } catch (docErr) {
          console.error('Document upload failed', docErr);
        }
      }

      localStorage.removeItem('hrms_employee_onboarding_draft');
      onSuccess();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to create employee. Please check all fields and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-surface-light border border-border rounded-2xl w-full max-w-2xl flex flex-col shadow-2xl overflow-visible" onClick={e => e.stopPropagation()}>
        
        {/* Bulk Onboarding Banner */}
        {onOpenImport && (
          <div className="bg-primary-500/10 border-b border-primary-500/20 px-6 py-2.5 flex items-center justify-between">
            <span className="text-xs text-primary-700 dark:text-primary-300 font-medium flex items-center gap-1.5">
              <FileSpreadsheet size={14} /> Need to onboard multiple employees?
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenImport();
              }}
              className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline cursor-pointer"
            >
              Bulk Import via Excel / CSV →
            </button>
          </div>
        )}

        {/* Wizard Header (Steps) */}
        <div className="bg-surface border-b border-border p-6 flex justify-between items-center relative">
           <div className="absolute top-1/2 left-10 right-10 h-0.5 bg-border -translate-y-1/2 z-0" />
           {steps.map((step, idx) => {
             const isCompleted = currentStep > idx;
             const isActive = currentStep === idx;
             return (
               <div key={step.id} className="relative z-10 flex flex-col items-center">
                 <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 text-sm font-bold transition-colors ${isCompleted ? 'bg-primary-600 border-primary-600 text-white' : isActive ? 'bg-surface border-primary-500 text-primary-500' : 'bg-surface border-border text-text-muted'}`}>
                   {isCompleted ? <Check size={16} /> : idx + 1}
                 </div>
                 <p className={`mt-2 text-xs font-semibold ${isActive || isCompleted ? 'text-text-primary' : 'text-text-muted'}`}>{step.title}</p>
               </div>
             );
           })}
        </div>

        {/* Content */}
        <div className="p-6 flex-1 overflow-y-auto max-h-[60vh]">
           
           <form id="onboarding-form" onKeyDown={(e) => {
             if (e.key === 'Enter') {
               e.preventDefault();
               if (currentStep < steps.length - 1) {
                 handleNext();
               } else {
                 handleSubmit(onSubmit, onError)();
               }
             }
           }} className="space-y-5">
             
             {currentStep === 0 && (
               <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                 <div className="flex items-center justify-between">
                   <h3 className="text-lg font-bold text-text-primary">Basic Information</h3>
                   <span className="text-xs text-text-muted">Step 1 of 4</span>
                 </div>

                 {/* Profile Picture Upload */}
                 <div className="flex items-center gap-4 p-3.5 bg-surface border border-border rounded-xl">
                   <div className="relative w-16 h-16 rounded-full overflow-hidden bg-primary-50 dark:bg-primary-950/40 border-2 border-dashed border-primary-300 dark:border-primary-700 flex items-center justify-center shrink-0">
                     {avatarPreview ? (
                       <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                     ) : (
                       <span className="text-sm font-bold text-primary-600 dark:text-primary-400">
                         {(watch('firstName')?.[0] || 'Photo').toUpperCase()}
                       </span>
                     )}
                   </div>
                   <div className="flex-1">
                     <label className="block text-xs font-bold text-text-primary mb-1">
                       Employee Profile Picture (Optional)
                     </label>
                     <input
                       type="file"
                       accept="image/*"
                       onChange={(e) => {
                         if (e.target.files && e.target.files[0]) {
                           const file = e.target.files[0];
                           setAvatarFile(file);
                           setAvatarPreview(URL.createObjectURL(file));
                         }
                       }}
                       className="text-xs text-text-secondary file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100 cursor-pointer"
                     />
                     <p className="text-[11px] text-text-muted mt-0.5">JPG, PNG or WebP. Visible in employee list and dashboard.</p>
                   </div>
                   {avatarFile && (
                     <button
                       type="button"
                       onClick={() => { setAvatarFile(null); setAvatarPreview(null); }}
                       className="text-xs text-red-500 hover:underline shrink-0"
                     >
                       Remove
                     </button>
                   )}
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">First Name *</label>
                     <input {...register('firstName')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" />
                     {errors.firstName && <p className="text-xs text-error-500 mt-1">{errors.firstName.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">Last Name *</label>
                     <input {...register('lastName')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" />
                     {errors.lastName && <p className="text-xs text-error-500 mt-1">{errors.lastName.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">Email</label>
                     <input type="email" {...register('email')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" />
                     {errors.email && <p className="text-xs text-error-500 mt-1">{errors.email.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">Phone</label>
                     <input {...register('phone')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" />
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Employee Code <InfoTooltip text="Unique company identifier (e.g. SK-001). Auto-assigned if left blank." /></label>
                     <input {...register('employeeCode')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 uppercase font-mono" placeholder="e.g. SK-101" />
                   </div>
                   <div>
                      <label className="block text-sm text-text-secondary mb-1 flex items-center">Link User Account * <InfoTooltip text="Every employee must be connected to an active login account. Select an existing user or create one." /></label>
                      <SearchableDropdown
                        options={displayedUsers.map(u => ({
                          value: u.id,
                          label: `${u.firstName} ${u.lastName} ${u.employee ? '(Exited - Ready to Re-hire)' : ''}`
                        }))}
                        value={userId || ''}
                        onChange={(val) => {
                          setValue('userId', val, { shouldValidate: true, shouldDirty: true });
                          const selectedUser = displayedUsers.find(u => u.id === val);
                          if (selectedUser?.userRoles && selectedUser.userRoles.length > 0) {
                            setValue('roleId', selectedUser.userRoles[0].roleId, { shouldDirty: true });
                          }
                        }}
                        placeholder="Select User Account"
                        error={errors.userId?.message}
                      />
                      {errors.userId && <p className="text-xs text-error-500 mt-1">{errors.userId.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">System Role (requires Account) <InfoTooltip text="Determines permission level: Employee, Sales User, Manager, or Admin." /></label>
                     <select {...register('roleId')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500">
                        <option value="">No Role</option>
                        {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                     </select>
                   </div>
                 </div>
               </div>
             )}

             {currentStep === 1 && (
               <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                 <h3 className="text-lg font-bold text-text-primary">Organization Assignment</h3>
                 <div className="grid grid-cols-2 gap-4">
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Company * <InfoTooltip text="Parent entity where employee is registered." /></label>
                     <select {...register('primaryCompanyId')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500">
                        <option value="">Select Company</option>
                        {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                     </select>
                     {errors.primaryCompanyId && <p className="text-xs text-error-500 mt-1">{errors.primaryCompanyId.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Office * <InfoTooltip text="Branch of posting. Sets default travel rates (UP: ₹3.5/km, Rajasthan: ₹4.0/km) and holiday calendar." /></label>
                     <select {...register('officeId')} disabled={!companyId} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                        <option value="">Select Office</option>
                        {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                     </select>
                     {errors.officeId && <p className="text-xs text-error-500 mt-1">{errors.officeId.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Department <InfoTooltip text="Business functional unit (e.g. Sales, Accounts, Projects)." /></label>
                     <select {...register('departmentId')} disabled={!officeId} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                        <option value="">Select Department</option>
                        {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                     </select>
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Designation <InfoTooltip text="Job title determining role hierarchy and responsibility." /></label>
                     <select {...register('designationId')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500">
                        <option value="">Select Designation</option>
                        {designations.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                     </select>
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Reporting Manager <InfoTooltip text="Immediate superior for leave, travel, and expense claim approvals." /></label>
                     <SearchableDropdown
                       options={allEmployees.map(emp => ({
                         value: emp.id,
                         label: `${emp.firstName} ${emp.lastName}`
                       }))}
                       value={watch('reportingManagerId') || ''}
                       onChange={(val) => {
                         setValue('reportingManagerId', val, { shouldValidate: true, shouldDirty: true });
                       }}
                       placeholder="No Manager"
                       error={errors.reportingManagerId?.message}
                     />
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Shift <InfoTooltip text="Working hours, grace period, and half-day cutoff for attendance." /></label>
                     <select {...register('shiftId')} disabled={!companyId} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                        <option value="">Default Shift</option>
                        {shifts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                     </select>
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Holiday Group <InfoTooltip text="Regional holiday calendar assigned to this office/team." /></label>
                     <select {...register('holidayGroupId')} disabled={!companyId} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 disabled:opacity-50">
                        <option value="">Default Calendar</option>
                        {holidayGroups.map(hg => <option key={hg.id} value={hg.id}>{hg.name}</option>)}
                     </select>
                   </div>
                   <div className="flex flex-col justify-center">
                     <label className="flex items-center gap-2 cursor-pointer mt-5 text-sm text-text-primary">
                        <input type="checkbox" {...register('allowMultipleCheckIn')} className="rounded border-border text-primary-600 focus:ring-primary-500" />
                        <span className="text-sm text-text-primary font-medium flex items-center">Allow Multiple Check-ins <InfoTooltip text="Enables field staff to record multiple site visits in a single day." /></span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" {...register('allowRemoteCheckIn')} className="rounded border-border text-primary-600 focus:ring-primary-500" />
                        <span className="text-sm text-text-primary font-medium flex items-center">Allow Remote Check-in <InfoTooltip text="Bypasses office GPS geofence / WiFi requirement for remote and field staff." /></span>
                      </label>
                      <label className="flex items-center gap-2 mt-2">
                        <input type="checkbox" {...register('ignoreAttendance')} className="rounded border-border text-primary-600 focus:ring-primary-500" />
                        <span className="text-sm text-text-primary font-medium flex items-center">Ignore Attendance (For Payroll) <InfoTooltip text="Calculates full month salary in payroll regardless of daily attendance records." /></span>
                      </label>
                    </div>
                 </div>
               </div>
             )}

             {currentStep === 2 && (
               <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                 <h3 className="text-lg font-bold text-text-primary">Identity & Financials</h3>
                 <div className="grid grid-cols-2 gap-4">
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Aadhaar Number <InfoTooltip text="12-digit Indian national identity number issued by UIDAI." /></label>
                     <input {...register('aadharNumber')} value={watch('aadharNumber') || ''} onChange={(e) => { const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 12); setValue('aadharNumber', digits, { shouldValidate: true, shouldDirty: true }); }} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 font-mono tracking-wider" placeholder="123412341234" maxLength={12} />
                     {errors.aadharNumber && <p className="text-xs text-error-500 mt-1">{errors.aadharNumber.message}</p>}
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">PAN Number <InfoTooltip text="10-character alphanumeric PAN (5 letters, 4 numbers, 1 letter, e.g. ABCDE1234F). Automatically converted to uppercase." /></label>
                     <input {...register('panNumber')} value={watch('panNumber') || ''} onChange={(e) => { const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); setValue('panNumber', upper, { shouldValidate: true, shouldDirty: true }); }} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 uppercase font-mono tracking-wider" placeholder="ABCDE1234F" maxLength={10} />
                     {errors.panNumber && <p className="text-xs text-error-500 mt-1">{errors.panNumber.message}</p>}
                   </div>
                   <div className="col-span-2 mt-4">
                      <h4 className="text-sm font-semibold text-text-primary border-b border-border pb-1 mb-3">Bank Details</h4>
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">Bank Name</label>
                     <input {...register('bankName')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" />
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">Account Number</label>
                     <input {...register('bankAccountNumber')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" />
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">IFSC Code <InfoTooltip text="11-character Indian Financial System Code (e.g. HDFC0001234). 4 letters, 0, 6 characters." /></label>
                     <input {...register('bankIfsc')} value={watch('bankIfsc') || ''} onChange={(e) => { const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11); setValue('bankIfsc', upper, { shouldValidate: true, shouldDirty: true }); }} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 uppercase font-mono" placeholder="HDFC0001234" maxLength={11} />
                   </div>
                   <div>
                     <label className="block text-sm text-text-secondary mb-1 flex items-center">Per KM Travel Rate (₹) <InfoTooltip text="Reimbursement rate per km. Automatically defaults to ₹3.5/km for UP/Central offices, and ₹4.0/km for Rajasthan if left empty." /></label>
                     <input type="number" step="0.5" {...register('perKmRate')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" placeholder="e.g. 10.0" />
                   </div>
                   <div className="col-span-2 mt-4">
                      <h4 className="text-sm font-semibold text-text-primary border-b border-border pb-1 mb-3">Statutory Setup</h4>
                    </div>
                    <div>
                      <label className="block text-sm text-text-secondary mb-1 flex items-center">PF / UAN Number <InfoTooltip text="12-digit Universal Account Number or Member ID for Provident Fund contribution." /></label>
                      <input {...register('pfNumber')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 font-mono" placeholder="e.g. 101234567890" />
                    </div>
                    <div>
                      <label className="block text-sm text-text-secondary mb-1 flex items-center">ESI Number / IP <InfoTooltip text="17-digit Insurance Person number for Employees State Insurance benefits." /></label>
                      <input {...register('esiNumber')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500 font-mono" placeholder="e.g. 31001234560000001" />
                   </div>
                   <div className="col-span-2 flex items-center gap-6">
                     <label className="flex items-center gap-2 cursor-pointer">
                       <input type="checkbox" {...register('pfEligible')} className="rounded border-border text-primary-600 focus:ring-primary-500" />
                       <span className="text-sm text-text-primary font-medium">Eligible for PF</span>
                     </label>
                     <label className="flex items-center gap-2 cursor-pointer">
                       <input type="checkbox" {...register('esiEligible')} className="rounded border-border text-primary-600 focus:ring-primary-500" />
                       <span className="text-sm text-text-primary font-medium">Eligible for ESI</span>
                     </label>
                   </div>
                   {watch('pfEligible') && (
                     <div>
                       <label className="block text-sm text-text-secondary mb-1">PF % (Override)</label>
                       <input type="number" step="0.1" {...register('pfPercentage')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" placeholder="e.g. 12" />
                     </div>
                   )}
                   {watch('esiEligible') && (
                     <div>
                       <label className="block text-sm text-text-secondary mb-1">ESI % (Override)</label>
                       <input type="number" step="0.1" {...register('esiPercentage')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500" placeholder="e.g. 0.75" />
                     </div>
                   )}
                   <div>
                     <label className="block text-sm text-text-secondary mb-1">Salary Basis</label>
                     <select {...register('salaryBasis')} className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:ring-2 focus:ring-primary-500">
                        <option value="GROSS">GROSS</option>
                        <option value="CTC">CTC</option>
                        <option value="BASIC">BASIC</option>
                     </select>
                   </div>
                 </div>
               </div>
             )}

             {currentStep === 3 && (
               <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
                 <h3 className="text-lg font-bold text-text-primary mb-1">Upload Documents</h3>
                 <p className="text-xs text-text-muted mb-3">Upload PF Form, ESI Form, or other employee credentials now, or manage them later in the profile.</p>

                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                   {/* PF Form Upload */}
                   <div className="p-3 bg-surface border border-border rounded-xl space-y-2">
                     <div className="flex items-center justify-between">
                       <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-1.5">
                         📄 PF Form / Declaration
                       </span>
                       {pfFormFile && (
                         <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded font-semibold">Attached</span>
                       )}
                     </div>
                     <input
                       type="file"
                       accept=".pdf,.png,.jpg,.jpeg"
                       onChange={(e) => {
                         if (e.target.files && e.target.files[0]) {
                           setPfFormFile(e.target.files[0]);
                         }
                       }}
                       className="text-xs text-text-secondary file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 cursor-pointer w-full"
                     />
                     {pfFormFile && (
                       <div className="flex items-center justify-between text-[11px] text-text-secondary">
                         <span className="truncate max-w-[200px]">{pfFormFile.name}</span>
                         <button type="button" onClick={() => setPfFormFile(null)} className="text-red-500 hover:underline">Remove</button>
                       </div>
                     )}
                   </div>

                   {/* ESI Form Upload */}
                   <div className="p-3 bg-surface border border-border rounded-xl space-y-2">
                     <div className="flex items-center justify-between">
                       <span className="text-xs font-bold text-text-primary uppercase tracking-wider flex items-center gap-1.5">
                         🏥 ESI Form / Declaration
                       </span>
                       {esiFormFile && (
                         <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded font-semibold">Attached</span>
                       )}
                     </div>
                     <input
                       type="file"
                       accept=".pdf,.png,.jpg,.jpeg"
                       onChange={(e) => {
                         if (e.target.files && e.target.files[0]) {
                           setEsiFormFile(e.target.files[0]);
                         }
                       }}
                       className="text-xs text-text-secondary file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 cursor-pointer w-full"
                     />
                     {esiFormFile && (
                       <div className="flex items-center justify-between text-[11px] text-text-secondary">
                         <span className="truncate max-w-[200px]">{esiFormFile.name}</span>
                         <button type="button" onClick={() => setEsiFormFile(null)} className="text-red-500 hover:underline">Remove</button>
                       </div>
                     )}
                   </div>
                 </div>
                 
                 <div className="bg-surface border-2 border-dashed border-border rounded-xl p-8 text-center hover:border-primary-500 hover:bg-primary-500/5 transition-colors cursor-pointer relative">
                    <input type="file" multiple className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={(e) => {
                      if (e.target.files) {
                        setDocuments(prev => [...prev, ...Array.from(e.target.files!)]);
                      }
                    }} />
                    <div className="w-12 h-12 bg-primary-500/10 text-primary-500 rounded-full flex items-center justify-center mx-auto mb-3">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                    </div>
                    <p className="text-sm font-medium text-text-primary">Click or drag files to upload</p>
                    <p className="text-xs text-text-muted mt-1">PDF, JPG, PNG up to 10MB each</p>
                 </div>

                 {documents.length > 0 && (
                   <div className="mt-4 space-y-2">
                     <h4 className="text-sm font-medium text-text-secondary">Selected Files ({documents.length})</h4>
                     <ul className="space-y-2">
                       {documents.map((file, idx) => (
                         <li key={idx} className="flex items-center justify-between p-3 bg-surface border border-border rounded-lg">
                           <span className="text-sm text-text-primary truncate mr-4">{file.name}</span>
                           <button type="button" onClick={() => setDocuments(docs => docs.filter((_, i) => i !== idx))} className="text-error-500 hover:bg-error-500/10 p-1 rounded-md shrink-0">
                             <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                           </button>
                         </li>
                       ))}
                     </ul>
                   </div>
                 )}
               </div>
             )}
           </form>
        </div>

        {/* Footer Actions */}
        <div className="p-6 bg-surface border-t border-border flex flex-col gap-3">
           {errorMsg && (
             <div className="text-sm text-error-500 bg-error-500/10 px-4 py-3 rounded-lg border border-error-500/20 flex items-start gap-2">
               <span className="font-semibold shrink-0">Error:</span>
               <span>{errorMsg}</span>
             </div>
           )}
           <div className="flex justify-between items-center">
             <button type="button" onClick={currentStep === 0 ? onClose : handlePrev} className="px-4 py-2 text-sm text-text-secondary bg-surface border border-border rounded-lg hover:bg-surface-hover flex items-center gap-2 transition-colors">
               {currentStep === 0 ? 'Cancel' : <><ChevronLeft size={16} /> Back</>}
             </button>

             {currentStep < steps.length - 1 ? (
               <button type="button" onClick={handleNext} className="px-6 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 flex items-center gap-2 font-medium transition-colors">
                  Next <ChevronRight size={16} />
               </button>
             ) : (
               <button type="button" onClick={handleSubmit(onSubmit, onError)} disabled={loading} className="px-6 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-500 flex items-center gap-2 font-medium disabled:opacity-50 transition-colors shadow-lg shadow-primary-600/20">
                  {loading ? 'Saving...' : <><Check size={16} /> Complete Onboarding</>}
               </button>
             )}
           </div>
        </div>

      </div>
    </div>
  );
}
