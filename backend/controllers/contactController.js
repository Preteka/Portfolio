const { Contact, ContactMock } = require('../models/contactModel');
const nodemailer = require('nodemailer');

// Setup Nodemailer transporter
const getTransporter = () => {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  // Console logging fallback if SMTP variables aren't set
  return {
    sendMail: async (options) => {
      console.log('----------------- MOCK EMAIL SENT -----------------');
      console.log(`From: ${options.from}`);
      console.log(`To: ${options.to}`);
      console.log(`Subject: ${options.subject}`);
      console.log(`Body:\n${options.text || options.html}`);
      console.log('---------------------------------------------------');
      return { messageId: 'mock-id-' + Math.random().toString(36).substring(7) };
    }
  };
};

const sendContactMessage = async (req, res) => {
  const { name, email, subject, message } = req.body;

  // Simple validation
  if (!name || !email || !subject || !message) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  // Regex check for email
  const emailRegex = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ success: false, message: 'Invalid email address' });
  }

  try {
    let savedMessage;
    const isDbConnected = req.app.get('dbConnected');

    if (isDbConnected) {
      savedMessage = await Contact.create({ name, email, subject, message });
    } else {
      savedMessage = await ContactMock.create({ name, email, subject, message });
    }

    const transporter = getTransporter();

    // 1. Email notification to me
    const meMailOptions = {
      from: '"Portfolio Form" <noreply@preteka.dev>',
      to: process.env.RECEIVER_EMAIL || 'preteka@example.com',
      subject: `New Portfolio Message: ${subject}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e4e4e7; border-radius: 8px;">
          <h2 style="color: #7c3aed; margin-bottom: 20px;">New Message Received</h2>
          <p><strong>Name:</strong> ${name}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Subject:</strong> ${subject}</p>
          <div style="background-color: #f4f4f5; padding: 15px; border-radius: 6px; margin-top: 15px;">
            <p style="margin: 0; white-space: pre-wrap;">${message}</p>
          </div>
          <p style="font-size: 12px; color: #a1a1aa; margin-top: 30px;">This submission was logged to the portfolio backend database.</p>
        </div>
      `
    };

    // 2. Confirmation email to visitor
    const visitorMailOptions = {
      from: `"Preteka" <${process.env.SMTP_USER || 'noreply@preteka.dev'}>`,
      to: email,
      subject: `Thank you for reaching out!`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #7c3aed; border-radius: 8px; background-color: #09090b; color: #ffffff;">
          <h2 style="color: #38bdf8; margin-bottom: 10px;">Hello ${name},</h2>
          <p>Thank you for getting in touch! I have received your message regarding "<strong>${subject}</strong>".</p>
          <p>I appreciate you taking the time to explore my portfolio. I will review your message and get back to you as soon as possible (usually within 24-48 hours).</p>
          <div style="border-left: 3px solid #7c3aed; padding-left: 15px; margin: 20px 0; color: #a1a1aa; font-style: italic;">
            "Build responsive web applications with clean code, modern technologies, and exceptional user experiences."
          </div>
          <p>Best regards,<br/><strong>Preteka</strong><br/>Software Engineer / Full Stack Developer</p>
          <div style="border-top: 1px solid #18181b; padding-top: 15px; margin-top: 30px; font-size: 11px; color: #71717a;">
            This is an automated confirmation of message receipt. Please do not reply directly to this email unless responding to personal follow-up.
          </div>
        </div>
      `
    };

    // Attempt sharing emails
    await transporter.sendMail(meMailOptions);
    await transporter.sendMail(visitorMailOptions);

    res.status(201).json({
      success: true,
      message: 'Message sent successfully! Both notifier and confirmative emails processed.',
      data: savedMessage
    });
  } catch (error) {
    console.error('Contact Submission Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process message or send emails. Please try again later.'
    });
  }
};

module.exports = { sendContactMessage };
