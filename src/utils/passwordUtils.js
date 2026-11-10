const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

async function hashPassword(password) {
    if (typeof password !== 'string' || password.length < 10) {
        throw new Error('La contraseña debe contener al menos 10 caracteres.');
    }

    const salt = crypto.randomBytes(16);
    const derivedKey = await scrypt(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
    return `scrypt$${SCRYPT_OPTIONS.N}$${SCRYPT_OPTIONS.r}$${SCRYPT_OPTIONS.p}$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedValue) {
    if (typeof password !== 'string' || typeof storedValue !== 'string') return false;

    const parts = storedValue.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

    const [, n, r, p, saltHex, keyHex] = parts;
    const options = { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 };
    if (!Number.isSafeInteger(options.N) || !Number.isSafeInteger(options.r) || !Number.isSafeInteger(options.p)) return false;
    if (!/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(keyHex)) return false;

    try {
        const expected = Buffer.from(keyHex, 'hex');
        const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length, options);
        return crypto.timingSafeEqual(expected, actual);
    } catch {
        return false;
    }
}

module.exports = { hashPassword, verifyPassword };
