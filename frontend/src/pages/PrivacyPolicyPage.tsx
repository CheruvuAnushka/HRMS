import { useNavigate } from 'react-router-dom';

const sections = [
  {
    id: 'introduction',
    title: '1. Introduction',
    content: `Cityscene Global Pvt. Ltd. ("Cityscene", "we", "our", or "us") is committed to protecting the privacy and security of the personal information of our employees and users of our Human Resource Management System ("HRMS"). This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our HRMS platform.

By accessing or using our HRMS platform, you acknowledge that you have read, understood, and agree to be bound by this Privacy Policy. If you do not agree with the terms of this policy, please discontinue use of the platform immediately and contact your HR administrator.`,
  },
  {
    id: 'information-collected',
    title: '2. Information We Collect',
    content: `We collect several categories of personal information to operate and manage the HRMS platform effectively:`,
    subsections: [
      {
        title: '2.1 Personal Identification Information',
        items: [
          'Full name, date of birth, gender, and nationality',
          'National ID / Aadhaar number, PAN card, or passport details',
          'Photograph and biometric data (where applicable)',
          'Emergency contact information',
        ],
      },
      {
        title: '2.2 Employment Information',
        items: [
          'Employee ID, designation, department, and reporting structure',
          'Date of joining, employment type, and work location',
          'Educational qualifications and professional certifications',
          'Previous employment history and references',
          'Performance reviews and appraisal records',
        ],
      },
      {
        title: '2.3 Compensation & Financial Information',
        items: [
          'Salary structure, CTC, and payroll details',
          'Bank account details for salary disbursement',
          'Tax declarations, Form 16, and investment proofs',
          'Expense claims and reimbursement records',
        ],
      },
      {
        title: '2.4 Attendance & Leave Information',
        items: [
          'Daily attendance logs, check-in and check-out times',
          'Leave applications, approvals, and balance records',
          'Travel requests and travel logs',
          'Remote work records',
        ],
      },
      {
        title: '2.5 Technical Information',
        items: [
          'IP address, browser type, and device identifiers',
          'Login activity and session logs',
          'Platform usage patterns and audit trails',
        ],
      },
    ],
  },
  {
    id: 'how-we-use',
    title: '3. How We Use Your Information',
    content: 'We use the personal information collected for the following purposes:',
    list: [
      'Managing employee records and maintaining accurate HR databases',
      'Processing payroll, reimbursements, and statutory deductions (PF, ESI, TDS)',
      'Administering leave, attendance, and time-management policies',
      'Facilitating performance management, appraisals, and training programs',
      'Ensuring compliance with applicable labour laws and regulatory requirements',
      'Communicating important organisational updates, policies, and announcements',
      'Managing onboarding and offboarding processes',
      'Generating reports and analytics to support organisational decision-making',
      'Maintaining system security, detecting fraud, and preventing unauthorised access',
    ],
  },
  {
    id: 'data-sharing',
    title: '4. Data Sharing and Disclosure',
    content: 'We do not sell, trade, or rent your personal information to third parties. We may share your data only in the following circumstances:',
    list: [
      'With authorised HR, finance, and management personnel on a need-to-know basis',
      'With third-party payroll processors, insurance providers, and benefits administrators under strict confidentiality agreements',
      'With government authorities and regulatory bodies as required by applicable law (e.g., Provident Fund, ESIC, Income Tax Department)',
      'With auditors or legal advisors bound by professional confidentiality obligations',
      'In the event of a merger, acquisition, or restructuring, subject to appropriate safeguards',
      'With your explicit written consent for any other purpose',
    ],
  },
  {
    id: 'data-retention',
    title: '5. Data Retention',
    content: `We retain your personal information for as long as required to fulfil the purposes described in this policy and to comply with applicable legal, regulatory, and contractual obligations.

Active employee records are maintained throughout the duration of employment. Following separation, we retain records for a period of seven (7) years or as otherwise required by applicable law. Specific data categories may have different retention periods based on statutory requirements.

After the applicable retention period expires, your data will be securely deleted or anonymised in accordance with our data disposal procedures.`,
  },
  {
    id: 'data-security',
    title: '6. Data Security',
    content: `We implement appropriate technical and organisational measures to protect your personal information against unauthorised access, alteration, disclosure, or destruction. These measures include:`,
    list: [
      'Encrypted data transmission using industry-standard TLS/SSL protocols',
      'Role-based access controls (RBAC) to limit data access to authorised personnel only',
      'Secure server infrastructure hosted in certified data centres',
      'Regular security audits, vulnerability assessments, and penetration testing',
      'Multi-factor authentication for administrative access',
      'Comprehensive audit logs for all data access and modification events',
    ],
  },
  {
    id: 'your-rights',
    title: '7. Your Rights',
    content: 'As an employee and data subject, you have the following rights regarding your personal information:',
    list: [
      'Right of Access: Request a copy of the personal information we hold about you',
      'Right to Rectification: Request correction of inaccurate or incomplete data',
      'Right to Erasure: Request deletion of your data where legally permissible',
      'Right to Restrict Processing: Request limitation of how we process your data',
      'Right to Data Portability: Receive your data in a structured, machine-readable format',
      'Right to Object: Object to processing based on legitimate interests',
      'Right to Withdraw Consent: Withdraw consent at any time where processing is consent-based',
    ],
  },
  {
    id: 'cookies',
    title: '8. Cookies and Tracking Technologies',
    content: `The HRMS platform uses session cookies and local storage mechanisms solely to maintain your authenticated session and remember your preferences. We do not use third-party advertising cookies or tracking technologies.

Session cookies are deleted automatically when you log out or close your browser. You may configure your browser to decline cookies; however, this may affect the functionality of the platform.`,
  },
  {
    id: 'third-party',
    title: '9. Third-Party Integrations',
    content: `The HRMS platform may integrate with third-party services such as accounting software, biometric attendance systems, communication platforms, or cloud storage providers. Each third-party integration is governed by its own privacy policy, and we ensure that all integrations comply with our data protection standards through contractual obligations.

We are not responsible for the privacy practices of third-party services and encourage you to review their respective privacy policies.`,
  },
  {
    id: 'policy-changes',
    title: '10. Changes to This Policy',
    content: `We reserve the right to update this Privacy Policy from time to time to reflect changes in our practices, technology, legal requirements, or other factors. When we make material changes, we will:`,
    list: [
      'Update the "Last Updated" date at the top of this page',
      'Notify employees via the HRMS notification system or email',
      'Where required by law, seek fresh consent before implementing changes',
    ],
  },
  {
    id: 'contact',
    title: '11. Contact Us',
    content: `If you have any questions, concerns, or requests regarding this Privacy Policy or the handling of your personal data, please contact our Data Protection Officer or HR department:`,
    contact: {
      company: 'Cityscene Global Pvt. Ltd.',
      department: 'Human Resources Department',
      email: 'hr@citysceneglobal.com',
      address: 'Mumbai, Maharashtra, India',
    },
  },
];

export default function PrivacyPolicyPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <span className="font-semibold text-gray-900 text-base">Cityscene HRMS</span>
          </div>
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-indigo-600 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </button>
        </div>
      </header>

      {/* Hero */}
      <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <span className="text-indigo-200 text-sm font-medium uppercase tracking-wider">Legal Document</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Privacy Policy</h1>
          <p className="text-indigo-200 text-base max-w-2xl">
            This policy describes how Cityscene Global Pvt. Ltd. collects, uses, and protects your personal information within the HRMS platform.
          </p>
          <div className="mt-6 flex flex-wrap gap-4 text-sm text-indigo-200">
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Effective Date: July 20, 2026
            </span>
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Last Updated: July 20, 2026
            </span>
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" />
              </svg>
              Version 1.0
            </span>
          </div>
        </div>
      </div>

      {/* Table of Contents */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-6 mb-8">
          <h2 className="text-sm font-semibold text-indigo-700 uppercase tracking-wider mb-4">Table of Contents</h2>
          <ol className="grid sm:grid-cols-2 gap-1.5">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="text-sm text-indigo-700 hover:text-indigo-900 hover:underline transition-colors"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </div>

        {/* Sections */}
        <div className="space-y-10">
          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden scroll-mt-20"
            >
              <div className="bg-gray-50 border-b border-gray-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-gray-900">{section.title}</h2>
              </div>
              <div className="px-6 py-5 space-y-4">
                {section.content && (
                  <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{section.content}</p>
                )}

                {/* Subsections with bullet lists */}
                {section.subsections && (
                  <div className="space-y-4 mt-2">
                    {section.subsections.map((sub) => (
                      <div key={sub.title}>
                        <h3 className="text-sm font-semibold text-gray-800 mb-2">{sub.title}</h3>
                        <ul className="space-y-1.5 pl-4">
                          {sub.items.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-sm text-gray-600">
                              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400 flex-shrink-0" />
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {/* Plain bullet list */}
                {section.list && (
                  <ul className="space-y-2 mt-1">
                    {section.list.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-gray-600">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400 flex-shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}

                {/* Contact block */}
                {section.contact && (
                  <div className="mt-3 bg-indigo-50 rounded-lg p-4 border border-indigo-100">
                    <div className="grid sm:grid-cols-2 gap-3 text-sm">
                      <div>
                        <span className="font-medium text-gray-700">Company: </span>
                        <span className="text-gray-600">{section.contact.company}</span>
                      </div>
                      <div>
                        <span className="font-medium text-gray-700">Department: </span>
                        <span className="text-gray-600">{section.contact.department}</span>
                      </div>
                      <div>
                        <span className="font-medium text-gray-700">Email: </span>
                        <a
                          href={`mailto:${section.contact.email}`}
                          className="text-indigo-600 hover:underline"
                        >
                          {section.contact.email}
                        </a>
                      </div>
                      <div>
                        <span className="font-medium text-gray-700">Address: </span>
                        <span className="text-gray-600">{section.contact.address}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>

        {/* Footer note */}
        <div className="mt-10 mb-12 text-center">
          <div className="inline-flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-full px-5 py-2.5 text-sm">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            This is an internal policy document. For questions, contact HR at{' '}
            <a href="mailto:hr@citysceneglobal.com" className="underline font-medium">hr@citysceneglobal.com</a>
          </div>
          <p className="mt-4 text-xs text-gray-400">© {new Date().getFullYear()} Cityscene Global Pvt. Ltd. All rights reserved.</p>
        </div>
      </div>
    </div>
  );
}
