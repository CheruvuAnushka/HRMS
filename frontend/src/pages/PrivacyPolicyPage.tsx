import { useNavigate } from 'react-router-dom';

const sections = [
  {
    id: 'intro',
    title: 'Introduction',
    content: `This Privacy Policy explains how S K Solar ("we," "us," or "our") collects, uses, processes, stores, and handles information when authorized users access or use the S K Solar mobile application (the "App").

S K Solar is an employee and workforce management application designed to help authorized employees perform workplace and human resource-related activities. Depending on the features enabled by the organization, the App may provide functionality related to attendance, leave management, employee profiles, business travel, expense claims, approvals, payroll information, and access to workplace documents.

By using the App, users acknowledge the data practices described in this Privacy Policy. Where consent or device permission is required by applicable law or platform requirements, the App will request such permission separately.`,
  },
  {
    id: 'information-collected',
    title: '1. Information We Collect and Process',
    content:
      'Depending on the features available to you and the permissions granted on your device, we may collect or process the following categories of information.',
    subsections: [
      {
        title: 'A. Personal and Employee Information',
        intro:
          'We may process personal and employment-related information provided by you or maintained by the organization, including:',
        items: [
          'Name',
          'Employee ID or user ID',
          'Email address',
          'Phone number',
          'Employee profile information',
          'Job title',
          'Department or team',
          'Attendance records',
          'Leave information and leave balances',
          'Travel request information',
          'Expense claim information',
          'Payroll and salary-related information',
          'Workplace requests and approval records',
          'Other employment-related information required to provide App functionality',
        ],
        outro:
          'This information is used to identify authorized users, maintain employee records, provide employee self-service features, and enable workplace and HR management functions.',
      },
      {
        title: 'B. Location Information',
        intro:
          'The App may collect or process precise and/or approximate location information when users access location-dependent features. Location information may be used for:',
        items: [
          'Attendance verification',
          'Recording employee check-in or check-out',
          'Confirming presence at an authorized workplace or designated work location',
          'Supporting location-based attendance functionality',
          'Geofencing, where enabled by the organization',
        ],
        outro:
          'Location access is used only in connection with relevant App features and according to the permissions granted by the user. Users can manage or revoke location permissions through their device settings. Disabling location access may prevent certain attendance or location-dependent features from functioning correctly.',
      },
      {
        title: 'C. Camera Access',
        intro: 'The App may request permission to access the device camera. Camera functionality may be used to:',
        items: [
          'Capture attendance selfies for attendance or identity verification',
          'Take photographs of receipts or bills',
          'Capture supporting documents',
          'Take photographs related to authorized business travel or workplace activities',
          'Provide visual evidence required for supported employee requests',
        ],
        outro:
          'Images captured using the App may be securely transmitted to the organization\'s workforce management system and made accessible to authorized personnel where required for the relevant business process. The App does not use camera access for unauthorized surveillance or monitoring.',
      },
      {
        title: 'D. Photos, Images, Documents, and Files',
        intro:
          'The App may allow users to select and upload photos, images, receipts, documents, or other supported files from their devices. Such content may be used for:',
        items: [
          'Expense and reimbursement claims',
          'Travel-related requests',
          'Uploading receipts and bills',
          'Providing supporting documents for employee requests',
          'Other authorized workplace processes',
        ],
        outro:
          'The App may also allow users to access, view, or download HR and workplace-related documents made available by the organization. Where supported, system-provided photo or document selection mechanisms may be used to allow users to select specific content from their devices.',
      },
      {
        title: 'E. Attendance Information',
        intro:
          'When employees use attendance functionality, the App may process information such as:',
        items: [
          'Employee or user identifier',
          'Attendance date',
          'Check-in time',
          'Check-out time',
          'Attendance status',
          'Location information where required',
          'Attendance selfie or photograph where required',
        ],
        outro:
          'This information is used to maintain attendance records and provide attendance management functionality to the organization and its authorized employees.',
      },
      {
        title: 'F. Leave Information',
        intro:
          'When users access leave management features, the App may process information including:',
        items: [
          'Leave type',
          'Leave dates',
          'Leave balance',
          'Reason for leave',
          'Leave application status',
          'Approval or rejection information',
          'Supporting documents, where applicable',
        ],
        outro: 'This information is used to process and manage employee leave requests.',
      },
      {
        title: 'G. Travel and Expense Information',
        intro:
          'If travel and expense management features are enabled, the App may process information related to:',
        items: [
          'Business travel requests',
          'Travel dates and destinations',
          'Travel-related details',
          'Expense amounts',
          'Expense categories',
          'Receipts, bills, or supporting documents',
          'Approval status',
        ],
        outro:
          'This information is used to manage authorized workplace travel and expense processes.',
      },
      {
        title: 'H. Device and Technical Information',
        intro:
          'We may process limited device and technical information necessary to operate, maintain, secure, and troubleshoot the App. This may include:',
        items: [
          'Device type or model',
          'Operating system and version',
          'App version',
          'IP address',
          'Network information',
          'Technical logs',
          'Crash reports',
          'Diagnostic information',
          'Device or application identifiers where necessary',
        ],
        outro:
          'This information may be used to maintain App functionality, troubleshoot technical issues, improve reliability, and protect the security of the App.',
      },
    ],
  },
  {
    id: 'how-we-use',
    title: '2. How We Use Information',
    content:
      'Information collected or processed through the S K Solar App may be used to:',
    list: [
      'Authenticate and identify authorized users',
      'Provide employee and workforce management functionality',
      'Maintain employee profiles',
      'Record and manage attendance',
      'Verify attendance using authorized location-based functionality',
      'Process attendance selfies where enabled',
      'Manage employee leave requests',
      'Display leave balances and request status',
      'Manage workplace travel requests',
      'Process expense and reimbursement claims',
      'Enable document and receipt uploads',
      'Facilitate workplace approval workflows',
      'Provide available payroll and salary-related information',
      'Provide access to workplace and HR documents',
      'Synchronize information with the organization\'s systems',
      'Maintain App security and reliability',
      'Diagnose technical issues',
      'Prevent unauthorized access or misuse',
      'Comply with applicable legal and regulatory requirements',
    ],
    outro:
      'We use personal and sensitive information only for legitimate purposes related to providing and operating the App and its supported workplace functionality.',
  },
  {
    id: 'how-we-share',
    title: '3. How We Share Information',
    content:
      'We do not sell or rent users\' personal information. Information may be disclosed or made accessible in the following circumstances.',
    subsections: [
      {
        title: 'A. Within the Organization',
        intro:
          'Information submitted, generated, or processed through the App may be accessible to authorized personnel within the organization. Depending on assigned roles and permissions, this may include:',
        items: [
          'Human resources personnel',
          'Managers and supervisors',
          'Administrators',
          'Finance or payroll personnel',
          'Other personnel authorized to manage relevant workplace processes',
        ],
        outro:
          'Access to information may vary according to the user\'s role and the organization\'s internal access controls.',
      },
      {
        title: 'B. Service Providers',
        intro: null,
        items: [],
        outro:
          'We may use trusted third-party service providers to support the technical operation of the App, such as cloud hosting, data storage, infrastructure, notifications, security, analytics, crash reporting, or diagnostic services. Such providers may process information only as necessary to provide their services and are expected to handle information in accordance with applicable contractual, confidentiality, and data protection requirements.',
      },
      {
        title: 'C. Legal Requirements',
        intro: null,
        items: [],
        outro:
          'We may disclose information where required by applicable law, regulation, court order, legal process, or a valid request from a government or public authority. Information may also be disclosed where reasonably necessary to protect the rights, security, safety, and integrity of the organization, the App, its users, or others.',
      },
    ],
  },
  {
    id: 'data-security',
    title: '4. Data Security',
    content:
      'We take reasonable technical and organizational measures designed to protect information processed through the App against unauthorized access, alteration, loss, misuse, disclosure, or destruction. Security measures may include:',
    list: [
      'Encryption of data during transmission using HTTPS/TLS',
      'Authentication and authorization controls',
      'Role-based access controls',
      'Restricted access to administrative functionality',
      'Secure server and storage practices',
      'Other appropriate technical and organizational safeguards',
    ],
    outro:
      'Users are responsible for maintaining the confidentiality of their login credentials and should promptly report suspected unauthorized access to the appropriate administrator. No electronic transmission or storage system can be guaranteed to be completely secure. We continuously aim to use reasonable safeguards appropriate to the nature of the information being processed.',
  },
  {
    id: 'data-retention',
    title: '5. Data Retention',
    content:
      'Information may be retained for as long as reasonably necessary to provide the App\'s workforce management services and fulfill organizational requirements. Retention periods may depend on:',
    list: [
      'Employment requirements',
      'Attendance record requirements',
      'Payroll and accounting requirements',
      'Taxation requirements',
      'Legal and regulatory obligations',
      'Organizational policies',
      'Contractual obligations',
      'Dispute resolution requirements',
    ],
    outro:
      'When information is no longer required, it may be deleted or anonymized in accordance with applicable requirements and organizational policies.',
  },
  {
    id: 'account-deletion',
    title: '6. Account and Data Deletion',
    content: `Users may request deletion of eligible personal information associated with their use of the App, subject to applicable legal, regulatory, employment, contractual, and organizational record-retention requirements.

Because S K Solar is an employee and workforce management application, certain user accounts and employment-related records may be created, controlled, or administered by the organization.

Users who wish to request deletion of their account or personal information should contact their HR department or authorized system administrator. Users may also contact us using the information provided in the Contact Us section of this Privacy Policy.

Certain information may need to be retained where required by applicable employment, payroll, taxation, accounting, financial, or other legal requirements. Eligible information that is not required to be retained will be deleted or anonymized after a valid deletion request has been verified and processed.`,
  },
  {
    id: 'device-permissions',
    title: '7. Device Permissions',
    content:
      'Depending on the features enabled and the Android version being used, the App may request the following device permissions:',
    permissionList: [
      {
        name: 'Location',
        description:
          'Location permission may be requested to verify attendance, validate check-in or check-out, and provide authorized location-based attendance functionality.',
      },
      {
        name: 'Camera',
        description:
          'Camera permission may be requested to capture attendance selfies, receipts, supporting documents, and authorized workplace-related photographs.',
      },
      {
        name: 'Photos and Media',
        description:
          'Where applicable, photo or media access may be used to allow users to select and upload images required for expense claims, travel requests, or other supported workplace processes.',
      },
      {
        name: 'Files and Storage',
        description:
          'Where applicable and supported by the device\'s operating system, file or storage access may be used to select, upload, view, or save documents related to supported workplace functionality.',
      },
      {
        name: 'Internet and Network Access',
        description:
          'Internet connectivity is required to communicate with the App\'s servers, authenticate users, synchronize information, upload authorized content, and retrieve workplace-related information.',
      },
    ],
    outro:
      'Users may manage applicable permissions through their device settings. Revoking certain permissions may cause related features to become unavailable or function incorrectly.',
  },
  {
    id: 'user-rights',
    title: '8. User Choices and Privacy Rights',
    content:
      'Depending on applicable laws and regulations, users may have certain rights regarding their personal information, including the right to:',
    list: [
      'Request access to eligible personal information',
      'Request correction of inaccurate information',
      'Request deletion of eligible personal information',
      'Request restriction of certain processing',
      'Object to certain processing where legally applicable',
      'Withdraw consent where processing is based on consent',
    ],
    outro:
      'Because certain information is maintained as part of the organization\'s employment and workforce records, requests may need to be submitted to the organization\'s HR department or authorized administrator. Users may also contact us regarding privacy-related questions using the contact details provided below.',
  },
  {
    id: 'childrens-privacy',
    title: '9. Children\'s Privacy',
    content: `The S K Solar App is designed for authorized employees and workplace users. It is not directed toward children under the age of 13 or the applicable minimum age required by law in the user's jurisdiction.

We do not knowingly collect personal information from children through the App for consumer purposes. If we become aware that personal information from a child has been collected inappropriately, reasonable steps will be taken to address or delete the information as required by applicable law.`,
  },
  {
    id: 'third-party',
    title: '10. Third-Party Services',
    content: `The App may use third-party technology or service providers to support certain technical functions, including cloud infrastructure, hosting, notifications, security, analytics, crash reporting, or diagnostics.

Where third-party service providers process information on our behalf, such processing is limited to purposes necessary to operate, maintain, secure, and improve the relevant App functionality. The data practices of third-party services used by the App will be considered when making applicable disclosures regarding data collection and sharing.`,
  },
  {
    id: 'international',
    title: '11. International Data Processing',
    content: `Depending on the technical infrastructure and service providers used to operate the App, information may be processed or stored on servers located outside the user's state, country, or region.

Where required by applicable law, reasonable safeguards will be implemented for the transfer and processing of personal information.`,
  },
  {
    id: 'policy-changes',
    title: '12. Changes to This Privacy Policy',
    content: `We may update this Privacy Policy periodically to reflect changes to the App, its functionality, our data practices, legal requirements, or regulatory obligations.

When changes are made, the "Last Updated" date at the beginning of this Privacy Policy will be revised. Users are encouraged to review this Privacy Policy periodically to remain informed about how information is handled.`,
  },
  {
    id: 'contact',
    title: '13. Contact Us',
    content:
      'If you have questions, concerns, or requests regarding this Privacy Policy or the handling of information through the S K Solar App, please contact us:',
    contact: {
      appName: 'S K Solar',
      entity: 'Shree Kalyan Solar',
      email: 'info@shreekalyansolar.com',
      website: 'shreekalyansolar.com',
      address: 'Jaipur',
    },
    outro:
      'For questions specifically related to employment information, attendance records, leave information, payroll information, expense records, or other organization-managed data, users should contact their HR department or authorized system administrator.',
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
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 6.343l-.707-.707m12.728 12.728l-.707-.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            </div>
            <span className="font-semibold text-gray-900 text-base">S K Solar</span>
          </div>
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-amber-600 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back
          </button>
        </div>
      </header>

      {/* Hero */}
      <div className="bg-gradient-to-br from-amber-500 to-orange-600 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <span className="text-orange-100 text-sm font-medium uppercase tracking-wider">Legal Document</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Privacy Policy</h1>
          <p className="text-orange-100 text-base max-w-2xl">
            This policy describes how S K Solar collects, uses, and protects your information when you access or use the S K Solar App.
          </p>
          <div className="mt-6 flex flex-wrap gap-5 text-sm text-orange-100">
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
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Table of Contents */}
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-6 mb-8">
          <h2 className="text-sm font-semibold text-amber-700 uppercase tracking-wider mb-4">Table of Contents</h2>
          <ol className="grid sm:grid-cols-2 gap-1.5">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="text-sm text-amber-700 hover:text-amber-900 hover:underline transition-colors"
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </div>

        {/* Sections */}
        <div className="space-y-8">
          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden scroll-mt-20"
            >
              <div className="bg-gray-50 border-b border-gray-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-gray-900">{section.title}</h2>
              </div>

              <div className="px-6 py-5 space-y-4 text-sm text-gray-600 leading-relaxed">
                {/* Main content */}
                {section.content && (
                  <p className="whitespace-pre-line">{section.content}</p>
                )}

                {/* Plain bullet list */}
                {section.list && (
                  <ul className="space-y-2">
                    {section.list.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}

                {/* Outro after plain list */}
                {section.outro && (
                  <p className="text-gray-600 mt-2">{section.outro}</p>
                )}

                {/* Subsections */}
                {section.subsections && (
                  <div className="space-y-5 mt-1">
                    {section.subsections.map((sub) => (
                      <div key={sub.title} className="bg-gray-50 rounded-lg p-4 border border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-800 mb-2">{sub.title}</h3>
                        {sub.intro && <p className="text-gray-600 mb-2">{sub.intro}</p>}
                        {sub.items.length > 0 && (
                          <ul className="space-y-1.5 mb-2">
                            {sub.items.map((item, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-gray-600">
                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                                {item}
                              </li>
                            ))}
                          </ul>
                        )}
                        {sub.outro && <p className="text-gray-600 mt-2">{sub.outro}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Permission list */}
                {section.permissionList && (
                  <div className="space-y-3 mt-1">
                    {section.permissionList.map((perm) => (
                      <div key={perm.name} className="flex gap-3 bg-gray-50 rounded-lg p-4 border border-gray-100">
                        <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <svg className="w-3.5 h-3.5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                          </svg>
                        </div>
                        <div>
                          <p className="font-semibold text-gray-800 mb-0.5">{perm.name}</p>
                          <p className="text-gray-600">{perm.description}</p>
                        </div>
                      </div>
                    ))}
                    {section.outro && <p className="text-gray-600 mt-1">{section.outro}</p>}
                  </div>
                )}

                {/* Contact block */}
                {section.contact && (
                  <div className="bg-amber-50 rounded-lg p-5 border border-amber-100 mt-2">
                    <div className="grid sm:grid-cols-2 gap-3">
                      {[
                        { label: 'App Name', value: section.contact.appName },
                        { label: 'Organization / Legal Entity', value: section.contact.entity },
                        { label: 'Email', value: section.contact.email },
                        { label: 'Website', value: section.contact.website },
                        { label: 'Address', value: section.contact.address },
                      ].map(({ label, value }) => (
                        <div key={label}>
                          <span className="font-medium text-gray-700">{label}: </span>
                          <span className="text-gray-600">{value}</span>
                        </div>
                      ))}
                    </div>
                    {section.outro && (
                      <p className="mt-4 pt-4 border-t border-amber-100 text-gray-600">
                        {section.outro}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-10 mb-12 text-center">
          <p className="text-xs text-gray-400">
            © {new Date().getFullYear()} S K Solar — eSunScope Solar. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
