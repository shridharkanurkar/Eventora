const Booking = require('../models/Booking');
const Event = require('../models/Event');
const OTP = require('../models/OTP');
const { sendOTPEmail, sendBookingEmail } = require('../utils/email');

const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

exports.sendBookingOTP = async (req, res) => {
    const email = req.user.email;
    const otp = generateOTP();
    await OTP.deleteMany({ email, action: 'event_booking' });
    const otpRecord = await OTP.create({ email, otp, action: 'event_booking' });

    try {
        await sendOTPEmail(email, otp, 'event_booking');
    } catch (error) {
        await OTP.deleteOne({ _id: otpRecord._id });
        console.error('Error sending booking verification OTP:', error);
        return res.status(502).json({ error: error.message || 'Unable to send booking OTP.' });
    }

    return res.json({ message: 'OTP sent to your email for booking confirmation.' });
};

exports.bookEvent = async (req, res) => {
    const {eventId, otp} = req.body;
    const otpRecord = await OTP.findOne({email: req.user.email, otp, action: 'event_booking'});
    if (!otpRecord) {
        return res.status(400).json({error: 'Invalid OTP'});
    }
    const event = await Event.findById(eventId);
    if (!event) {
        return res.status(404).json({error: 'Event not found'});
    }
    if (event.totalSeats <= 0) {
        return res.status(400).json({error: 'No seats available for this event'});
    }

    const existingBooking = await Booking.findOne({ userId: req.user._id, eventId: eventId });
    if (existingBooking) {
        return res.status(400).json({error: 'You have already booked this event'});
    }

    const booking = await Booking.create({
        userId: req.user._id,
        eventId : eventId,
        status: 'pending',
        paymentStatus: 'non_paid',
        amount: event.ticketPrice
    });

    await OTP.deleteMany({email: req.user.email, action: 'event_booking'}); // Remove the OTP after successful booking
    res.status(201).json({ message: 'Booking created successfully. Please proceed to payment.', booking });
};

exports.confirmBooking = async (req, res) => {
    const paymentStatus = req.body.paymentStatus; // 'paid' or 'non_paid'
    if(!['paid', 'non_paid'].includes(paymentStatus)){
        return res.status(400).json({error: 'Invalid payment status'});
    }
    const booking = await Booking.findById(req.params.id).populate('eventId');
    if (!booking) {
        return res.status(404).json({error: 'Booking not found'});
    }
    if(booking.status === 'confirmed'){
        return res.status(400).json({error: 'Booking is already confirmed'});
    }
    const event = await Event.findById(booking.eventId);
    if(event.totalSeats <= 0){
        return res.status(400).json({error: 'No seats available for this event'});
    }

    booking.status = 'confirmed';
    if(paymentStatus){
        booking.paymentStatus = paymentStatus;
    }
    await booking.save();
    event.totalSeats -= 1;
    await event.save();
    await sendBookingEmail(req.user.email, event.title, booking._id);
    res.json({ message: 'Booking confirmed successfully', booking });
}

exports.getMyBookings = async (req, res) => {
    const filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
    const bookings = await Booking.find(filter)
        .sort({ createdAt: -1 })
        .populate('eventId')
        .populate('userId', 'name email');
    res.json(bookings);
}

exports.cancelBooking = async (req, res) => {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
        return res.status(404).json({error: 'Booking not found'});
    }
    if (req.user.role !== 'admin' && booking.userId.toString() !== req.user._id.toString()) {
        return res.status(403).json({error: 'You are not authorized to cancel this booking'});
    }

    const wasConfirmed = booking.status === 'confirmed';
    booking.status = 'cancelled';
    await booking.save();
    if(wasConfirmed){
        const event = await Event.findById(booking.eventId);
        if(event){
            event.totalSeats += 1;
            await event.save();
        }
    }

    await booking.deleteOne();
    return res.json({ message: 'Booking cancelled successfully' });
}
