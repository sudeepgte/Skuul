export type EmailTemplateKey =
  | 'SCHOOL_REGISTERED'
  | 'SCHOOL_APPROVED'
  | 'SCHOOL_REJECTED'
  | 'SCHOOL_INFO_REQUIRED'
  | 'TEACHER_REGISTERED'
  | 'TEACHER_APPROVED'
  | 'TEACHER_REJECTED'
  | 'TEACHER_CLASS_ASSIGNED'
  | 'TEACHER_SCHOOL_UPDATE'
  | 'STUDENT_REGISTERED'
  | 'STUDENT_APPROVED'
  | 'STUDENT_REJECTED';

export interface EmailTemplatePayload {
  schoolName?: string;
  schoolCode?: string;
  applicantName?: string;
  recipientEmail?: string;
  referenceId?: string;
  assignedSummary?: string;
  reason?: string;
  loginUrl?: string;
  statusUrl?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLayout(
  heading: string,
  bodyHtml: string,
  cta?: { label: string; url: string },
): string {
  const ctaBlock = cta
    ? `<div style="margin-top:24px;">
         <a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#DA7B93;color:#FFFFFF;font-weight:700;text-decoration:none;font-size:14px;">
           ${escapeHtml(cta.label)}
         </a>
       </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#1C3334;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F4F8F8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#2F4454;border-radius:20px;border:1px solid rgba(255,255,255,0.14);overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;background:#1C3334;border-bottom:1px solid rgba(255,255,255,0.1);">
              <div style="font-size:20px;font-weight:800;color:#FFFFFF;letter-spacing:-0.02em;">Skiilskuul</div>
              <div style="font-size:11px;color:#DA7B93;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-top:2px;">Learn · Connect · Grow</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.6;color:#E7F1F3;">
              <h1 style="margin:0 0 14px;font-size:22px;color:#FFFFFF;letter-spacing:-0.02em;">${escapeHtml(heading)}</h1>
              ${bodyHtml}
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background:#1C3334;border-top:1px solid rgba(255,255,255,0.08);font-size:12px;color:#9CB7BB;">
              This is an automated transactional message from Skiilskuul. Please do not share sensitive credentials via email.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailTemplate(
  template: EmailTemplateKey,
  data: EmailTemplatePayload,
): RenderedEmail {
  const schoolName = data.schoolName?.trim() || 'your school';
  const schoolCode = data.schoolCode?.trim() || 'N/A';
  const applicantName = data.applicantName?.trim() || 'there';
  const reason = data.reason?.trim();
  const loginUrl = data.loginUrl || 'http://localhost:5173/login';
  const statusUrl = data.statusUrl || loginUrl;

  switch (template) {
    case 'SCHOOL_REGISTERED': {
      const subject = 'Your Skiilskuul school registration has been received';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>Thank you for registering <strong>${escapeHtml(schoolName)}</strong> on Skiilskuul. Your application has been received and is currently <strong>Pending Super Admin Verification</strong>.</p>
        <div style="padding:14px 16px;border-radius:12px;background:#1C3334;margin:16px 0;font-size:14px;">
          <div><strong>School:</strong> ${escapeHtml(schoolName)}</div>
          <div><strong>Registration Code:</strong> <code>${escapeHtml(schoolCode)}</code></div>
          <div><strong>Status:</strong> PENDING APPROVAL</div>
        </div>
        <p>Our platform team will review your details shortly and notify you as soon as a decision is made.</p>`;
      const text = `Your Skiilskuul registration for ${schoolName} (Code: ${schoolCode}) has been received and is PENDING APPROVAL. Check status: ${statusUrl}`;
      return {
        subject,
        html: wrapLayout('Registration Received', bodyHtml, {
          label: 'Check Registration Status',
          url: statusUrl,
        }),
        text,
      };
    }

    case 'SCHOOL_APPROVED': {
      const subject = 'Congratulations! Your school has been approved on Skiilskuul';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>Great news! <strong>${escapeHtml(schoolName)}</strong> (Code: <code>${escapeHtml(schoolCode)}</code>) has been <strong>APPROVED</strong> on Skiilskuul.</p>
        <p>You can now sign in to your School Admin Portal to manage teachers, students, clubs, events, competitions, learning activities, and announcements.</p>`;
      const text = `Congratulations! ${schoolName} (${schoolCode}) has been APPROVED on Skiilskuul. Sign in here: ${loginUrl}`;
      return {
        subject,
        html: wrapLayout('School Approved', bodyHtml, {
          label: 'Open School Admin Portal',
          url: loginUrl,
        }),
        text,
      };
    }

    case 'SCHOOL_REJECTED': {
      const subject = 'Update regarding your Skiilskuul school registration';
      const reasonHtml = reason
        ? `<div style="padding:12px 16px;border-radius:12px;background:#2E151B;border:1px solid rgba(218,123,147,0.35);margin:14px 0;"><strong>Review Remarks:</strong> ${escapeHtml(reason)}</div>`
        : '';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>We reviewed the registration for <strong>${escapeHtml(schoolName)}</strong> (Code: <code>${escapeHtml(schoolCode)}</code>). Unfortunately, it could not be approved at this time.</p>
        ${reasonHtml}
        <p>If you believe this was an error or would like guidance on resubmitting, please contact Skiilskuul Support.</p>`;
      const text = `Update: ${schoolName} (${schoolCode}) registration was rejected.${reason ? ` Remarks: ${reason}` : ''} Sign in: ${statusUrl}`;
      return {
        subject,
        html: wrapLayout('Registration Update', bodyHtml, {
          label: 'View Registration Status',
          url: statusUrl,
        }),
        text,
      };
    }

    case 'SCHOOL_INFO_REQUIRED': {
      const subject = 'Action required: Additional information for your Skiilskuul registration';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>Our team needs additional information before completing the review of <strong>${escapeHtml(schoolName)}</strong> (${escapeHtml(schoolCode)}).</p>
        ${reason ? `<div style="padding:12px 16px;border-radius:12px;background:#1C3334;margin:14px 0;"><strong>Requested Details:</strong> ${escapeHtml(reason)}</div>` : ''}`;
      const text = `Action required for ${schoolName} (${schoolCode}).${reason ? ` Details: ${reason}` : ''} Update: ${statusUrl}`;
      return {
        subject,
        html: wrapLayout('Additional Information Needed', bodyHtml, {
          label: 'Update Registration',
          url: statusUrl,
        }),
        text,
      };
    }

    case 'TEACHER_REGISTERED': {
      const subject = 'Your Skiilskuul Teacher Registration Has Been Received';
      const refLine = data.referenceId
        ? `<div><strong>Reference ID:</strong> <code>${escapeHtml(data.referenceId)}</code></div>`
        : '';
      const emailLine = data.recipientEmail
        ? `<div><strong>Registered Email:</strong> ${escapeHtml(data.recipientEmail)}</div>`
        : '';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>Thank you for registering with Skiilskuul.</p>
        <p>Your teacher registration has been successfully submitted to <strong>${escapeHtml(schoolName)}</strong>.</p>
        <div style="padding:14px 16px;border-radius:12px;background:#1C3334;margin:16px 0;font-size:14px;">
          <div><strong>Teacher Name:</strong> ${escapeHtml(applicantName)}</div>
          ${emailLine}
          <div><strong>School:</strong> ${escapeHtml(schoolName)} (${escapeHtml(schoolCode)})</div>
          ${refLine}
          <div><strong>Current Status:</strong> PENDING REVIEW</div>
        </div>
        <p>Your registration is currently awaiting review by the school administration.</p>
        <p>You will receive another email when your application is approved or rejected.</p>
        <p>Thank you for joining Skiilskuul.</p>`;
      const text = `Hello ${applicantName},\n\nThank you for registering with Skiilskuul. Your teacher registration has been successfully submitted to ${schoolName} (${schoolCode}) and is awaiting review by the school administration. You will receive another email when your application is approved or rejected.`;
      return {
        subject,
        html: wrapLayout('Teacher Registration Received', bodyHtml),
        text,
      };
    }

    case 'TEACHER_APPROVED': {
      const subject = 'Congratulations! Your Skiilskuul Teacher Account Is Approved';
      const assignedBlock = data.assignedSummary
        ? `<div style="padding:12px 16px;border-radius:12px;background:#1C3334;margin:14px 0;"><strong>Assigned Classes / Subjects:</strong> ${escapeHtml(data.assignedSummary)}</div>`
        : '';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p><strong>Congratulations!</strong></p>
        <p>Your teacher registration at <strong>${escapeHtml(schoolName)}</strong> has been <strong>approved</strong>.</p>
        ${assignedBlock}
        <p>You can now log in to your Skiilskuul Teacher Dashboard and access the features available to your account.</p>
        <p>Welcome to Skiilskuul!</p>`;
      const text = `Congratulations ${applicantName}! Your teacher registration at ${schoolName} has been approved.${data.assignedSummary ? ` Assigned: ${data.assignedSummary}.` : ''} Log in to your Teacher Dashboard: ${loginUrl}`;
      return {
        subject,
        html: wrapLayout('Teacher Account Approved', bodyHtml, {
          label: 'Open Teacher Dashboard',
          url: loginUrl,
        }),
        text,
      };
    }

    case 'TEACHER_REJECTED': {
      const subject = 'Update Regarding Your Skiilskuul Teacher Registration';
      const reasonBlock = reason
        ? `<div style="padding:12px 16px;border-radius:12px;background:#2E151B;border:1px solid rgba(218,123,147,0.35);margin:14px 0;"><strong>Reason / Remarks:</strong> ${escapeHtml(reason)}</div>`
        : '';
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>Thank you for your interest in joining <strong>${escapeHtml(schoolName)}</strong> on Skiilskuul.</p>
        <p>After review, your teacher registration status has been updated to <strong>NOT APPROVED (REJECTED)</strong> at this time.</p>
        ${reasonBlock}
        <p>For clarification or guidance on next steps, please reach out to your school administration or Skiilskuul Support.</p>`;
      const text = `Hello ${applicantName}, your teacher registration at ${schoolName} was not approved at this time.${reason ? ` Reason: ${reason}` : ''} Please contact your school administration for clarification.`;
      return {
        subject,
        html: wrapLayout('Teacher Registration Update', bodyHtml),
        text,
      };
    }

    case 'TEACHER_CLASS_ASSIGNED': {
      const subject = `New Class Assignment at ${schoolName}`;
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>Your school administration at <strong>${escapeHtml(schoolName)}</strong> has assigned a new class/subject to your Teacher Dashboard.</p>
        ${data.assignedSummary ? `<div style="padding:14px 16px;border-radius:12px;background:#1C3334;margin:16px 0;font-size:14px;"><strong>Assignment:</strong> ${escapeHtml(data.assignedSummary)}</div>` : ''}
        <p>Sign in to view your assigned students, publish announcements, share learning content, and manage assessments.</p>`;
      const text = `Hello ${applicantName}, you have a new class assignment at ${schoolName}${data.assignedSummary ? `: ${data.assignedSummary}` : ''}. Open your dashboard: ${loginUrl}`;
      return {
        subject,
        html: wrapLayout('New Class Assignment', bodyHtml, {
          label: 'View My Classes',
          url: loginUrl,
        }),
        text,
      };
    }

    case 'TEACHER_SCHOOL_UPDATE': {
      const subject = `Important Update from ${schoolName}`;
      const bodyHtml = `
        <p>Hello ${escapeHtml(applicantName)},</p>
        <p>${escapeHtml(reason || 'A new update has been posted in your Skiilskuul Teacher Inbox.')}</p>`;
      const text = `Hello ${applicantName}, important update from ${schoolName}: ${reason || 'Please check your Teacher Inbox.'} ${loginUrl}`;
      return {
        subject,
        html: wrapLayout('Important School Update', bodyHtml, {
          label: 'Open Teacher Inbox',
          url: loginUrl,
        }),
        text,
      };
    }

    case 'STUDENT_REGISTERED':
      return {
        subject: `New student registration pending for ${schoolName}`,
        html: wrapLayout(
          'Student Registration Pending',
          `<p><strong>${escapeHtml(applicantName)}</strong> has submitted a student registration for <strong>${escapeHtml(schoolName)}</strong> and is waiting for School Admin review.</p>`,
          { label: 'Review Student', url: loginUrl },
        ),
        text: `${applicantName} registered as a student for ${schoolName} and requires review: ${loginUrl}`,
      };

    case 'STUDENT_APPROVED':
      return {
        subject: `Welcome to ${schoolName} on Skiilskuul`,
        html: wrapLayout(
          'Student Account Approved',
          `<p>Hello ${escapeHtml(applicantName)},</p><p>Your student account at <strong>${escapeHtml(schoolName)}</strong> has been <strong>APPROVED</strong>. Sign in to explore your Student Dashboard.</p>`,
          { label: 'Open Student Dashboard', url: loginUrl },
        ),
        text: `Your student account at ${schoolName} has been approved. Sign in: ${loginUrl}`,
      };

    case 'STUDENT_REJECTED':
      return {
        subject: `Update on your student registration at ${schoolName}`,
        html: wrapLayout(
          'Student Registration Update',
          `<p>Hello ${escapeHtml(applicantName)},</p><p>Your student registration at <strong>${escapeHtml(schoolName)}</strong> was not approved.${reason ? ` Remarks: ${escapeHtml(reason)}` : ''}</p>`,
        ),
        text: `Your student registration at ${schoolName} was rejected.${reason ? ` Remarks: ${reason}` : ''}`,
      };
  }
}
