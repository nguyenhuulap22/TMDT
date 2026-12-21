export function getRegistrationPasswordError(password) {
  if (password.length < 8) return 'Mật khẩu tối thiểu 8 ký tự.';
  if (!/[A-Z]/.test(password)
    || !/[a-z]/.test(password)
    || !/[^A-Za-z0-9]/.test(password)) {
    return 'Mật khẩu cần có chữ hoa, chữ thường và ký tự đặc biệt.';
  }
  if (new TextEncoder().encode(password).length > 72) {
    return 'Mật khẩu không được vượt quá 72 byte.';
  }
  return '';
}

export function getRegistrationPhoneError(phone) {
  const normalizedPhone = phone.replace(/\s/g, '');
  if (!normalizedPhone) return '';
  return /^(0|\+84)[0-9]{8,10}$/.test(normalizedPhone)
    ? ''
    : 'Số điện thoại không hợp lệ.';
}
