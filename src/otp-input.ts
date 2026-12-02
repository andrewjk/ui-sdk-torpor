export { default as OTPInput } from "./otp-input/OtpInput.torp";
export { default as OTPInputGroup } from "./otp-input/OtpInputGroup.torp";
export { default as OTPInputSeparator } from "./otp-input/OtpInputSeparator.torp";
export { default as OTPInputSlot } from "./otp-input/OtpInputSlot.torp";
export { createOTPInputController } from "@ui-sdk/core/otp-input";
export type {
	OTPInputApi,
	OTPInputChangeOptions,
	OTPInputController,
	OTPInputOptions,
	OTPInputPattern,
	OTPInputSlotData,
	OTPInputSlotProps,
	OTPInputSlotState,
	OTPInputState,
	OTPInputValueChangeReason,
	OtpInputPrimitive,
} from "@ui-sdk/core/otp-input";
