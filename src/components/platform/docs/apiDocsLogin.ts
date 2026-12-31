// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Docs of the App login endpoints: an app's own users sign up, in and out. Responses and messages are what
// the server returns (internal/platform/login.go in the backend).

import type { DocEndpoint, DocGroup } from './apiDocsContent';

const meta = { request_id: 'req_6f1c2a9e4b7d4c3a8e5f1b2d9c7a4e6f' };
const ok = (data: unknown) => ({ data, error: null, meta });
const fail = (code: string, message: string) => ({ data: null, error: { code, message }, meta });

const DONE = ok({ ok: true });
const EMAIL = 'asha@example.com';
const PASSWORD = 'correct horse 42';
const USER_ID = '3f0c1a52-6b7e-4c1d-9a54-0d2f7c9e8b11';
const LINK_TOKEN = 'TOKEN_FROM_THE_LINK';
const KEY = { 'X-Api-Key': 'YOUR_PUBLIC_KEY' };

const TOKENS = {
  access_token: 'eyJhbGciOiJSUzI1NiIs…',
  refresh_token: 'eyJhbGciOiJIUzUxMiIs…',
  token_type: 'Bearer',
  expires_in: 900,
  refresh_expires_in: 2592000,
};

const EMAIL_PARAM = { name: 'email', in: 'body', description: 'The user\'s email address. Upper and lower case are the same.' } as const;
const REDIRECT_PARAM = {
  name: 'redirect_url',
  in: 'body',
  description: 'Optional. The page of your app that the link in the email opens. It must be a saved redirect address, exactly as you send it. Left out: the base\'s first redirect address.',
} as const;
const BEARER_PARAM = { name: 'Authorization', in: 'header', description: 'Bearer and the access_token of the user.' } as const;
const SIGNED_IN = { ...KEY, Authorization: 'Bearer ACCESS_TOKEN' };
const LINK_NOTE = 'The link opens your page with ?token=…&type=… in its address. type is verification, password-reset or invite, so one page can handle all three.';
const REFRESH_PARAM = { name: 'refresh_token', in: 'body', description: 'The refresh_token of the last login or refresh.' } as const;

const NO_REDIRECT = fail(
  'no_redirect_address',
  'The base has no redirect address, so email links have nowhere to go. An owner adds one in Developer > Login settings.'
);

const SIGNUP: DocEndpoint = {
  id: 'auth-signup',
  title: 'Sign up',
  method: 'POST',
  path: '/auth/signup',
  summary: 'Creates a user of your app. New users get the base\'s default roles.',
  params: [
    EMAIL_PARAM,
    { name: 'password', in: 'body', description: 'Must meet the password rules in Login settings.' },
    { name: 'first_name, last_name', in: 'body', description: 'Optional, unless Login settings require them.' },
    { name: 'attributes', in: 'body', description: 'Custom fields, each a list of texts: {"company": ["Acme"]}.' },
    REDIRECT_PARAM,
  ],
  notes: [
    'With email verification on (the default), the user can\'t log in until they open the link in their email. Send the token of the link to Verify an email address.',
    LINK_NOTE,
    'You can\'t choose a role here. To add a user with a role, call Add an app user with roles from your server.',
    'Users are shared by the bases of a workspace. Their roles are per base.',
  ],
  examples: [
    {
      title: 'A new user',
      method: 'POST',
      path: '/auth/signup',
      headers: KEY,
      body: { email: EMAIL, password: PASSWORD, first_name: 'Asha' },
      status: 201,
      response: ok({
        id: USER_ID, username: EMAIL, email: EMAIL, first_name: 'Asha',
        enabled: false, email_verified: false, pending_activation: true,
      }),
    },
    {
      title: 'No redirect address for the email link',
      description: 'Nothing is created. An owner adds a redirect address, then the user can sign up.',
      method: 'POST',
      path: '/auth/signup',
      headers: KEY,
      body: { email: EMAIL, password: PASSWORD },
      status: 409,
      response: NO_REDIRECT,
    },
    {
      title: 'A redirect address that isn\'t saved',
      method: 'POST',
      path: '/auth/signup',
      headers: KEY,
      body: { email: EMAIL, password: PASSWORD, redirect_url: 'https://app.example.com/other' },
      status: 400,
      response: fail('redirect_not_allowed', 'redirect_url is not one of the base\'s redirect addresses. It must be exactly as saved in Developer > Login settings.'),
    },
  ],
};

const LOGIN: DocEndpoint = {
  id: 'auth-login',
  title: 'Log in',
  method: 'POST',
  path: '/auth/login',
  summary: 'Signs a user in and returns their tokens.',
  params: [EMAIL_PARAM, { name: 'password', in: 'body', description: 'The user\'s password.' }],
  notes: [
    'Send access_token as Authorization: Bearer with every later request, next to your public key. Roles & rules then apply to this user instead of Anonymous.',
    'The access token works for expires_in seconds (15 minutes by default). Then call Refresh the access token.',
  ],
  examples: [
    {
      title: 'Email and password',
      method: 'POST',
      path: '/auth/login',
      headers: KEY,
      body: { email: EMAIL, password: PASSWORD },
      status: 200,
      response: ok(TOKENS),
    },
    {
      title: 'Wrong email or password',
      method: 'POST',
      path: '/auth/login',
      headers: KEY,
      body: { email: EMAIL, password: 'wrong' },
      status: 401,
      response: fail('invalid_credentials', 'invalid username or password'),
    },
  ],
};

const REFRESH: DocEndpoint = {
  id: 'auth-refresh',
  title: 'Refresh the access token',
  method: 'POST',
  path: '/auth/refresh',
  summary: 'Returns new tokens for a refresh token.',
  params: [REFRESH_PARAM],
  notes: ['Store both tokens of the answer: the refresh token can change too.'],
  examples: [
    { title: 'New tokens', method: 'POST', path: '/auth/refresh', headers: KEY, body: { refresh_token: TOKENS.refresh_token }, status: 200, response: ok(TOKENS) },
  ],
};

const LOGOUT: DocEndpoint = {
  id: 'auth-logout',
  title: 'Log out',
  method: 'POST',
  path: '/auth/logout',
  summary: 'Ends the session of a refresh token. Its tokens stop working.',
  params: [REFRESH_PARAM],
  examples: [
    { title: 'End the session', method: 'POST', path: '/auth/logout', headers: KEY, body: { refresh_token: TOKENS.refresh_token }, status: 200, response: DONE },
  ],
};

const USERINFO: DocEndpoint = {
  id: 'auth-userinfo',
  title: 'Get the logged-in user',
  method: 'GET',
  path: '/auth/userinfo',
  summary: 'Returns the user of the access token: the user ID, and the details and roles that Login settings › In the access token puts in it.',
  params: [BEARER_PARAM],
  examples: [
    {
      title: 'Who is logged in',
      method: 'GET',
      path: '/auth/userinfo',
      headers: SIGNED_IN,
      status: 200,
      response: ok({ sub: USER_ID, email: EMAIL, email_verified: true, preferred_username: EMAIL, given_name: 'Asha' }),
    },
  ],
};

const USER_PROFILE: DocEndpoint = {
  id: 'auth-user-profile',
  title: 'Get the sign-up fields',
  method: 'GET',
  path: '/auth/user-profile',
  summary: 'Returns the fields and custom attributes sign-up takes, to build a form from.',
  examples: [
    {
      title: 'The fields',
      method: 'GET',
      path: '/auth/user-profile',
      headers: KEY,
      status: 200,
      response: ok({
        fields: {
          username: { required: true }, password: { required: true },
          email: { required: false }, first_name: { required: false }, last_name: { required: false },
        },
        attributes: [],
      }),
    },
  ],
};

const PERMISSIONS: DocEndpoint = {
  id: 'auth-permissions',
  title: 'Get what the user may do',
  method: 'GET',
  path: '/auth/permissions',
  summary: 'Returns the user\'s roles, and what they may read and write in each table and storage folder: all, own or none.',
  params: [{ ...BEARER_PARAM, description: 'Bearer and the access_token of the user. Left out: what visitors (Anonymous) may do.' }],
  notes: [
    'Use it to hide buttons and pages that would be refused. The rules are checked on every request anyway.',
    'own means only the records the user owns.',
    'manage_users is true when a role of the user may manage app users and the User management API is on. manage_base is the same for tables and fields, with the Base management API.',
    'A secret key may do everything, so it gets 400 here.',
  ],
  examples: [
    {
      title: 'A signed-in user',
      method: 'GET',
      path: '/auth/permissions',
      headers: SIGNED_IN,
      status: 200,
      response: ok({
        user_id: USER_ID,
        roles: ['authenticated', 'editor'],
        tables: [{ id: 'tbl_0190f1a2b3c47d4e8f50123456789a01', name: 'Orders', read: 'all', write: 'own' }],
        folders: [{ name: 'photos', read: 'all', write: 'none' }],
        manage_users: false,
        manage_base: false,
      }),
    },
  ],
};

const UPDATE_PROFILE: DocEndpoint = {
  id: 'auth-profile',
  title: 'Change the user\'s own profile',
  method: 'PATCH',
  path: '/auth/profile',
  summary: 'Changes the name and custom fields of the logged-in user. Only what you send changes.',
  params: [
    BEARER_PARAM,
    { name: 'first_name, last_name', in: 'body', description: 'The new names.' },
    { name: 'attributes', in: 'body', description: 'Custom fields, each a list of texts. Fields you leave out stay as they are.' },
  ],
  notes: ['The email can\'t be changed here. An owner changes it on App users.'],
  examples: [
    {
      title: 'A new last name',
      method: 'PATCH',
      path: '/auth/profile',
      headers: SIGNED_IN,
      body: { last_name: 'Rao' },
      status: 200,
      response: ok({ id: USER_ID, username: EMAIL, email: EMAIL, first_name: 'Asha', last_name: 'Rao', enabled: true, email_verified: true }),
    },
  ],
};

const CHANGE_PASSWORD: DocEndpoint = {
  id: 'auth-change-password',
  title: 'Change the user\'s own password',
  method: 'POST',
  path: '/auth/change-password',
  summary: 'Changes the password of the logged-in user, ends their sessions on every device and returns new tokens for this one.',
  params: [
    BEARER_PARAM,
    { name: 'current_password', in: 'body', description: 'The password they use now.' },
    { name: 'new_password', in: 'body', description: 'Must meet the password rules in Login settings.' },
  ],
  notes: ['Save the new tokens: the old ones stop working. If access_token is null, the password was changed but the user has to log in again.'],
  examples: [
    {
      title: 'A new password',
      method: 'POST',
      path: '/auth/change-password',
      headers: SIGNED_IN,
      body: { current_password: PASSWORD, new_password: 'better horse 77' },
      status: 200,
      response: ok(TOKENS),
    },
  ],
};

const FORGOT_PASSWORD: DocEndpoint = {
  id: 'auth-forgot-password',
  title: 'Ask for a password reset',
  method: 'POST',
  path: '/auth/forgot-password',
  summary: 'Emails the user a link to choose a new password.',
  params: [EMAIL_PARAM, REDIRECT_PARAM],
  notes: ['The answer is the same when no account has this email, so nobody can find out who has one.', LINK_NOTE],
  examples: [
    { title: 'Send the link', method: 'POST', path: '/auth/forgot-password', headers: KEY, body: { email: EMAIL }, status: 200, response: DONE },
    { title: 'No redirect address for the email link', method: 'POST', path: '/auth/forgot-password', headers: KEY, body: { email: EMAIL }, status: 409, response: NO_REDIRECT },
  ],
};

const SET_PASSWORD: DocEndpoint = {
  id: 'auth-password',
  title: 'Set a new password',
  method: 'POST',
  path: '/auth/password',
  summary: 'Sets a password with the token of a reset or invite link. A token works once.',
  params: [
    { name: 'token', in: 'body', description: 'The token in the address the link opened.' },
    { name: 'new_password', in: 'body', description: 'Must meet the password rules in Login settings.' },
  ],
  examples: [
    { title: 'Choose a password', method: 'POST', path: '/auth/password', headers: KEY, body: { token: LINK_TOKEN, new_password: PASSWORD }, status: 200, response: DONE },
  ],
};

const VERIFY_EMAIL: DocEndpoint = {
  id: 'auth-verify-email',
  title: 'Verify an email address',
  method: 'POST',
  path: '/auth/verify-email',
  summary: 'Confirms an email with the token of a verification link, and activates the account. A token works once.',
  params: [{ name: 'token', in: 'body', description: 'The token in the address the link opened.' }],
  examples: [
    {
      title: 'Confirm the email',
      method: 'POST',
      path: '/auth/verify-email',
      headers: KEY,
      body: { token: LINK_TOKEN },
      status: 200,
      response: ok({ user_id: USER_ID, username: EMAIL, email: EMAIL, activated: true }),
    },
  ],
};

const RESEND_VERIFICATION: DocEndpoint = {
  id: 'auth-resend-verification',
  title: 'Send the verification email again',
  method: 'POST',
  path: '/auth/resend-verification',
  summary: 'Emails a new verification link, if the account still needs one.',
  params: [EMAIL_PARAM, REDIRECT_PARAM],
  notes: ['The answer is the same when no account needs the email.'],
  examples: [
    { title: 'Send it again', method: 'POST', path: '/auth/resend-verification', headers: KEY, body: { email: EMAIL }, status: 200, response: DONE },
  ],
};

export const LOGIN_GROUP: DocGroup = {
  id: 'app-login',
  title: 'App login',
  endpoints: [SIGNUP, LOGIN, REFRESH, LOGOUT, USERINFO, PERMISSIONS, UPDATE_PROFILE, CHANGE_PASSWORD, USER_PROFILE, FORGOT_PASSWORD, SET_PASSWORD, VERIFY_EMAIL, RESEND_VERIFICATION],
};

export const LOGIN_SUMMARY = LOGIN_GROUP.endpoints.map((e) => ({ method: e.method, path: e.path, does: e.title }));

export const ACCESS_ERROR_CODES: { code: string; status: number; when: string }[] = [
  { code: 'unauthorized', status: 401, when: 'No API key was sent, or it is not a valid key of this base (wrong, revoked or expired)' },
  { code: 'invalid_token', status: 401, when: 'The user\'s access token is wrong or expired: refresh it, or log in again' },
  { code: 'session_revoked', status: 401, when: 'The login has ended, or a refresh token was used twice: show the login page' },
  { code: 'token_revoked', status: 401, when: 'The user was signed out: show the login page' },
  { code: 'invalid_credentials', status: 401, when: 'Wrong email or password. After several wrong passwords the account is locked for a while and the right password gives this too' },
  { code: 'authentication_failed', status: 401, when: 'The login didn\'t work for another reason: let the user try again' },
  { code: 'user_disabled', status: 401, when: 'The user is blocked. Can also be 403' },
  { code: 'account_disabled', status: 403, when: 'The user is blocked' },
  { code: 'account_setup_incomplete', status: 403, when: 'The email isn\'t confirmed, or no password was chosen yet: offer to send the email again' },
  { code: 'forbidden', status: 403, when: 'The roles of the user (or Anonymous) don\'t allow the call, the website isn\'t one of the allowed websites, or Base management was called without a secret key or role that can make schema changes, or User management without a secret key or role that can manage app users' },
  { code: 'app_access_required', status: 403, when: 'The user is logged in but may not use this app. An owner gives access on App users' },
  { code: 'signup_disabled', status: 403, when: 'Sign-up is off in Login settings' },
  { code: 'user_exists', status: 409, when: 'Sign-up with an email that already has an account' },
  { code: 'no_redirect_address', status: 409, when: 'An email link is needed, but the base has no redirect address in Login settings' },
  { code: 'redirect_not_allowed', status: 400, when: 'The redirect_url isn\'t a saved redirect address of the base' },
  { code: 'session_limit_exceeded', status: 409, when: 'The user is logged in on too many devices' },
  { code: 'invalid_one_time_token', status: 400, when: 'The link of the email was used already or has expired: offer a new email' },
  { code: 'invalid_email', status: 400, when: 'Not a valid email address' },
  { code: 'invalid_username', status: 400, when: 'The email has characters that can\'t be used' },
  { code: 'password_policy_violation', status: 400, when: 'The password is too weak; the message names the rule' },
  { code: 'missing_required_field', status: 400, when: 'A field is missing; the message names it' },
  { code: 'missing_required_attribute', status: 400, when: 'A custom field that Login settings require is missing' },
  { code: 'invalid_attribute_value', status: 400, when: 'A custom field has a wrong value' },
  { code: 'attribute_not_allowed', status: 400, when: 'A custom field that Login settings don\'t have, or users may not change' },
  { code: 'attribute_too_large', status: 400, when: 'A custom field is too long, or has too many values' },
];
