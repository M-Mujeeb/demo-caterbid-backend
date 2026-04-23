import mongoose from "mongoose";

const PaymentSchema = new mongoose.Schema(
    {
        requestId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Request",
            required: true
        },
        bidId:{
            type: mongoose.Schema.Types.ObjectId,
            ref: "Bid",
            required: true
        },
        providerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Provider",
            required: true
        },
        paymentIntentId: {type: String, required: true},
        chargeId: {type:String},
        //balancetxnid removed 
        checkoutSessionId: {type: String, required: true},
        currency: {type: String, required: true},
        bidAmountInCents: {type: Number, required: true},
        stripeFeeInCents: {type: Number, required: true},
        // platform fee also includes stipe fees
        platformFeeInCents: {type: Number, required: true},
        requesteePaidInCents: {type: Number, required: true},
        providerReceivedInCents: {type: Number, required: true},
        platformEarnedInCents: {type: Number, required: true},

        //our commission percentage
        // commissionRateSnapshot: {type: Number, required: true},
        //calculated money our platform recieves
        // commissionCents:{type: Number, required: true},
        // netCents: {type: Number, required: true},
        status:{
            type: String,
            enum: [
                "checkout_created",
                "succeeded_pending_availability",
                "available",
                "transferred"
            ],
            default: "checkout_created"
        },
        availableOn: {type: Date},
        transferId: {type: String} ,
        
    },
    { timestamps: true}
);
export default mongoose.model("Payment", PaymentSchema);
