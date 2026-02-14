const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { readData, writeData, generateId } = require('../utils/fileHandler');
const { JWT_SECRET } = require('../middleware/auth');

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function forgotPin(req, res) {
  try {
    const { email, collegeId } = req.body;
    if (!email || !collegeId) {
      return res.status(400).json({ message: 'email and collegeId are required' });
    }

    const users = readData('users');
    const colleges = readData('colleges');
    const user = users.find(u => u.email === email && u.collegeId === collegeId);
    const college = colleges.find(c => c._id === collegeId);

    if (!user) {
      return res.status(404).json({ message: 'No account found with this college email.' });
    }
    if (!college) {
      return res.status(400).json({ message: 'Invalid college.' });
    }
    const domain = email.split('@')[1]?.toLowerCase();
    if (domain !== college.emailDomain && domain !== 'technician.local') {
      return res.status(400).json({ message: `Email must be from @${college.emailDomain}` });
    }

    const otp = generateOtp();
    const expiresAt = Date.now() + OTP_EXPIRY_MS;
    const raw = readData('otps');
    const otpsList = Array.isArray(raw) ? raw : [];
    const filtered = otpsList.filter(o => !(o.email === email && o.collegeId === collegeId));
    filtered.push({ email, collegeId, otp, expiresAt });
    writeData('otps', filtered);

    // In development: log OTP to console. For production, use SendGrid/Resend/Nodemailer with env vars.
    console.log(`[Forgot PIN] OTP for ${email} (college ${collegeId}): ${otp} (expires in 10 min)`);
    // TODO: send real email when SMTP/API is configured, e.g.:
    // await sendEmail({ to: email, subject: 'CampusOps PIN reset', text: `Your OTP is ${otp}. Valid for 10 minutes.` });

    res.json({ message: 'OTP sent to your college email. Check your inbox (and console in dev).' });
  } catch (err) {
    console.error('forgotPin error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function resetPin(req, res) {
  try {
    const { email, collegeId, otp, newPin } = req.body;
    if (!email || !collegeId || !otp || !newPin) {
      return res.status(400).json({ message: 'email, collegeId, otp, and newPin are required' });
    }
    if (String(newPin).length < 4) {
      return res.status(400).json({ message: 'PIN must be at least 4 characters' });
    }

    const otpsRaw = readData('otps');
    const otpsList = Array.isArray(otpsRaw) ? otpsRaw : [];
    const record = otpsList.find(o => o.email === email && o.collegeId === collegeId);
    if (!record) {
      return res.status(400).json({ message: 'Invalid or expired OTP. Request a new one.' });
    }
    if (Date.now() > record.expiresAt) {
      writeData('otps', otpsList.filter(o => !(o.email === email && o.collegeId === collegeId)));
      return res.status(400).json({ message: 'OTP has expired. Request a new one.' });
    }
    if (record.otp !== String(otp).trim()) {
      return res.status(400).json({ message: 'Invalid OTP.' });
    }

    const users = readData('users');
    const userIndex = users.findIndex(u => u.email === email && u.collegeId === collegeId);
    if (userIndex === -1) {
      return res.status(404).json({ message: 'User not found.' });
    }
    const hashedPin = await bcrypt.hash(String(newPin), 10);
    users[userIndex].pin = hashedPin;
    writeData('users', users);
    writeData('otps', otpsList.filter(o => !(o.email === email && o.collegeId === collegeId)));

    res.json({ message: 'PIN reset successfully. You can sign in with your new PIN.' });
  } catch (err) {
    console.error('resetPin error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function login(req, res) {
  try {
    const { fullName, pin, email, role, collegeId } = req.body;
    if (!fullName || !pin || !email || !role || !collegeId) {
      return res.status(400).json({ message: 'fullName, pin, email, role, and collegeId are required' });
    }

    const users = readData('users');
    let user = users.find(u => u.email === email && u.collegeId === collegeId);

    if (!user) {
      // New user - create account
      const hashedPin = await bcrypt.hash(pin, 10);
      user = {
        _id: generateId(),
        fullName,
        email,
        pin: hashedPin,
        role,
        collegeId,
      };
      users.push(user);
      writeData('users', users);
    } else {
      // Existing user - verify PIN
      const match = await bcrypt.compare(pin, user.pin);
      if (!match) {
        return res.status(401).json({ 
          message: 'Invalid PIN. If you forgot your PIN, please contact support or delete your account to re-register.' 
        });
      }
      // Update user info if changed (name, role)
      if (user.fullName !== fullName || user.role !== role) {
        user.fullName = fullName;
        user.role = role;
        const userIndex = users.findIndex(u => u._id === user._id);
        if (userIndex !== -1) {
          users[userIndex] = user;
          writeData('users', users);
        }
      }
    }

    const { pin: _, ...userWithoutPin } = user;
    const token = jwt.sign(
      { userId: user._id, role: user.role, collegeId: user.collegeId },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({ user: userWithoutPin, token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
}

module.exports = { login, forgotPin, resetPin };
