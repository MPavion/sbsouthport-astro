import test from 'node:test';
import assert from 'node:assert/strict';
import { importedPhotoAllowed, listingPhoto } from '../scripts/lib/photos.mjs';

const base = { status: 'live', importedPhoto: 'acme.webp', claimed: true, importedPhotoApproved: true };

test('imported photo shows only when claimed and approved', () => {
  assert.equal(importedPhotoAllowed(base), true);
  assert.equal(importedPhotoAllowed({ ...base, claimed: false }), false);
  assert.equal(importedPhotoAllowed({ ...base, importedPhotoApproved: false }), false);
  assert.equal(importedPhotoAllowed({ ...base, importedPhotoApproved: undefined }), false);
  assert.equal(importedPhotoAllowed({ ...base, status: 'closed' }), false);
  assert.equal(importedPhotoAllowed({ ...base, importedPhoto: '' }), false);
});

test('unsafe file names are refused', () => {
  assert.equal(importedPhotoAllowed({ ...base, importedPhoto: '../secret.webp' }), false);
  assert.equal(importedPhotoAllowed({ ...base, importedPhoto: 'a/b.webp' }), false);
  assert.equal(importedPhotoAllowed({ ...base, importedPhoto: 'acme.jpg' }), false);
});

test('owner photo wins, then approved imported photo, else none', () => {
  assert.equal(listingPhoto({ ...base, image: '/images/listings/own.jpg' }), '/images/listings/own.jpg');
  assert.equal(listingPhoto(base), '/images/imported/acme.webp');
  assert.equal(listingPhoto({ ...base, claimed: false }), null);
});
