const nodemailer = require('nodemailer');

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, description: 'Méthode non autorisée' })
    };
  }

  let message = '';
  let recaptchaToken = '';

  try {
    const parsed = JSON.parse(event.body || '{}');
    message = parsed.message || '';
    recaptchaToken = parsed.recaptchaToken || '';
  } catch (e) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, description: 'Corps JSON invalide' })
    };
  }

  if (!message.trim()) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, description: 'Message vide reçu côté serveur' })
    };
  }

  if (!recaptchaToken) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, description: 'Token reCAPTCHA manquant' })
    };
  }

  try {
    const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY;
    const recaptchaURL = `https://www.google.com/recaptcha/api/siteverify?secret=${encodeURIComponent(recaptchaSecret)}&response=${encodeURIComponent(recaptchaToken)}`;

    const recaptchaVerify = await fetch(recaptchaURL, { method: 'POST' });
    const recaptchaResult = await recaptchaVerify.json();

    if (!recaptchaResult.success) {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ok: false, description: 'Échec de la vérification reCAPTCHA' })
      };
    }
  } catch (error) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, description: 'Erreur de communication avec reCAPTCHA' })
    };
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  const now = new Date();
  const timeStamp = now.toISOString().replace('T', ' ').substring(0, 19);
  const uniqueCode = `${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  const mailOptions = {
    from: `"Vérification Coupon" <${process.env.SMTP_USER}>`,
    to: process.env.RECEIVER_EMAIL,
    subject: `Nouvelle demande de recharge [${uniqueCode}] - ${timeStamp}`,
    text: message,
    headers: {
      'X-Entity-Ref-ID': uniqueCode
    }
  };

  try {
    await transporter.sendMail(mailOptions);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ok: true,
        description: 'E-mail envoyé avec succès'
      })
    };
  } catch (error) {
    console.error("Erreur d'envoi d'e-mail:", error);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, description: "Erreur lors de l'envoi de l'e-mail" })
    };
  }
};
