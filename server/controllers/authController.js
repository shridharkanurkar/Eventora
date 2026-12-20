const User = require('../models/user');
const bcrypt = require('bcryptjs');
const OTP = require('../models/OTP');
const jwt = require('jsonwebtoken');
const { sendOTPEmail } = require('../utils/email');

const generateToken = (id,role) => {
    return jwt.sign({id,role},process.env.JWT_SECRET,{
        expiresIn: '7d'
    });
}

const sendAccountVerificationOtp = async (email) => {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await OTP.deleteMany({ email, action: 'account_verification' });
    const otpRecord = await OTP.create({ email, otp, action: 'account_verification' });

    try {
        await sendOTPEmail(email, otp, 'account_verification');
    } catch (error) {
        await OTP.deleteOne({ _id: otpRecord._id });
        throw error;
    }
};

exports.registerUser = async(req , res) => {
    const { name, email, password } = req.body;
    try {
        const existingUser = await User.findOne({ email });
        if (existingUser?.isVerified) {
            return res.status(409).json({ error: 'User already exists' });
        }

        if (existingUser) {
            const passwordMatches = await bcrypt.compare(password, existingUser.password);
            if (!passwordMatches) {
                return res.status(409).json({
                    error: 'An unverified account already exists. Use its password to request a new OTP.'
                });
            }

            try {
                await sendAccountVerificationOtp(email);
            } catch (error) {
                return res.status(502).json({ error: error.message });
            }

            return res.status(200).json({
                message: 'A new verification code has been sent to your email.',
                email: existingUser.email
            });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const user = await User.create({
            name,
            email,
            password: hashedPassword,
            role: 'user',
            isVerified: false
        });

        try {
            await sendAccountVerificationOtp(email);
        } catch (error) {
            await User.deleteOne({ _id: user._id });
            return res.status(502).json({ error: error.message });
        }

        return res.status(201).json({
            message: 'User registered successfully. Please check your email for the OTP to verify your account.',
            email: user.email
        });
    } catch (error) {
        return res.status(400).json({ error: error.message });
    }
};

//Login user
exports.loginUser = async(req, res) => {
    const {email, password} = req.body;
    let user = await User.findOne({email});
    if(!user){
        return res.status(400).json({error: 'Invalid credentials,please Sign Up first'});
    }
    const isMatch = await bcrypt.compare(password,user.password);
    if(!isMatch){
        return res.status(400).json({error: 'Invalid credentials'});
    }
    if(!user.isVerified && user.role === 'user'){
        try {
            await sendAccountVerificationOtp(email);
        } catch (error) {
            return res.status(502).json({ error: error.message });
        }
        return res.status(403).json({
            needsVerification: true,
            error: 'Account not verified. A new OTP has been sent to your email.'
        });
    }

    res.json({
        message: 'Login successful',
        user: {
            _id : user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            token: generateToken(user._id,user.role)
        }
    })

};


// Verify OTP
exports.verifyOtp = async(req,res) => {
    const {email, otp} = req.body;
    const otpRecord = await OTP.findOne({email, otp, action: 'account_verification'});
    if (!otpRecord) {
        return res.status(400).json({error: 'Invalid OTP'});
    }
    const user = await User.findOneAndUpdate({email}, {isVerified: true});
    await OTP.deleteMany({email, action: 'account_verification'}); // Remove the OTP after successful verification
    res.json({
        message: 'Account verified successfully. You can now log in.',
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        token: generateToken(user._id,user.role)
    });
};