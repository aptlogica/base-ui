// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com

// Docs of the user management endpoints: a customer's server adds and lists the base's app users, sets their roles and
// blocks them. Responses and messages are what the server returns (internal/platform/users.go in the backend).

import type { DocEndpoint, DocGroup } from './apiDocsContent';

const meta = { request_id: 'req_6f1c2a9e4b7d4c3a8e5f1b2d9c7a4e6f' };
const ok = (data: unknown) => ({ data, error: null, meta });

const USER_ID = '3f0c1a52-6b7e-4c1d-9a54-0d2f7c9e8b11';
const KEY = { 'X-Api-Key': 'YOUR_SECRET_KEY' };
const USER = {
  id: USER_ID,
  email: 'asha@example.com',
  first_name: 'Asha',
  last_name: '',
  status: 'active',
  email_verified: true,
  attributes: {},
  roles: ['viewer'],
  created_at: '2026-11-03T09:15:00Z',
};

const USER_PARAM = { name: 'user', in: 'path', description: 'The user\'s ID: sub in Get the logged-in user, or id in List app users.' } as const;
const NEEDS = 'Call it from your server with a secret key that can manage app users, while the User management API is on in Developer > Overview. Or call it from your app with the public key and the access token of a user whose role has User management in Roles & rules > Management.';
const MANAGER = 'A signed-in user can\'t change their own roles or block themselves, and can\'t give, take or block a role that allows more than their own: 403 forbidden.';
const SHARED = 'Warning: this works on every base of the workspace, not only this one, because an app user has one account for all of them. The answer repeats it in warning.';

const LIST: DocEndpoint = {
  id: 'list-users',
  title: 'List app users',
  method: 'GET',
  path: '/users',
  summary: 'Returns the app users who have a role on this base.',
  params: [
    { name: 'search', in: 'query', description: 'Part of the email or name.' },
    { name: 'status', in: 'query', description: 'active, pending or blocked. Whether the email is confirmed is email_verified.' },
    { name: 'limit', in: 'query', description: 'Users to read per page, 1 to 100. Default 50.' },
    { name: 'cursor', in: 'query', description: 'meta.next_cursor of the previous page.' },
  ],
  notes: [NEEDS, 'A page can hold fewer users than limit, or none. Keep reading until next_cursor is null.'],
  examples: [
    {
      title: 'The first page',
      method: 'GET',
      path: '/users?limit=50',
      headers: KEY,
      status: 200,
      response: { data: [USER], error: null, meta: { ...meta, next_cursor: null, has_more: false, limit: 50 } },
    },
  ],
};

const CREATE: DocEndpoint = {
  id: 'create-user',
  title: 'Add an app user with roles',
  method: 'POST',
  path: '/users',
  summary: 'Creates a user with a password, or invites them by email, and gives them roles on this base.',
  params: [
    { name: 'email', in: 'body', description: 'Required. The user\'s email address.' },
    { name: 'password', in: 'body', description: 'Required unless invite is true. Must meet the password rules in Login settings.' },
    { name: 'invite', in: 'body', description: 'true: the user gets an email and chooses their own password.' },
    { name: 'roles', in: 'body', description: 'Role names. Leave it out for the base\'s default roles.' },
    { name: 'first_name, last_name', in: 'body', description: 'Optional, unless Login settings require them.' },
    { name: 'attributes', in: 'body', description: 'Custom fields, each a list of texts: {"company": ["Acme"]}.' },
  ],
  notes: [
    NEEDS,
    MANAGER + ' They can only invite, not send a password.',
    'Sign up takes no role, because anyone can call it with the public key. Use this call from your server instead.',
    'With a password the email counts as verified, so check it yourself first. To change that, turn off Mark added users as verified in Developer > Login settings.',
    '409 user_exists can also mean the account was made on another base of the workspace. Give that user a role with Set an app user\'s roles.',
  ],
  examples: [
    {
      title: 'With a password',
      method: 'POST',
      path: '/users',
      headers: KEY,
      body: { email: USER.email, password: 'correct horse 42', first_name: 'Asha', roles: ['editor'] },
      status: 201,
      response: ok({ ...USER, roles: ['editor'], email_status: 'queued' }),
    },
    {
      title: 'By invite',
      method: 'POST',
      path: '/users',
      headers: KEY,
      body: { email: USER.email, invite: true, roles: ['editor'] },
      status: 201,
      response: ok({ ...USER, first_name: '', status: 'pending', email_verified: false, roles: ['editor'], email_status: 'queued' }),
    },
  ],
};

const GET: DocEndpoint = {
  id: 'get-user',
  title: 'Get an app user',
  method: 'GET',
  path: '/users/{user}',
  summary: 'Returns one app user with their roles on this base.',
  params: [USER_PARAM],
  notes: [NEEDS, 'A user without a role on this base is 404 not_found.'],
  examples: [{ title: 'One user', method: 'GET', path: `/users/${USER_ID}`, headers: KEY, status: 200, response: ok(USER) }],
};

const SET_ROLES: DocEndpoint = {
  id: 'set-user-roles',
  title: 'Set an app user\'s roles',
  method: 'PUT',
  path: '/users/{user}/roles',
  summary: 'Makes the user\'s roles on this base exactly the list you send. Roles on other bases don\'t change.',
  params: [USER_PARAM, { name: 'roles', in: 'body', description: 'Required. The full list of role names, or [] for none.' }],
  notes: [
    NEEDS,
    MANAGER,
    'It can also give a user their first role on this base. With [] the other calls answer 404 for the user until they get a role again.',
  ],
  examples: [
    { title: 'Make the user an editor', method: 'PUT', path: `/users/${USER_ID}/roles`, headers: KEY, body: { roles: ['editor'] }, status: 200, response: ok({ ...USER, roles: ['editor'] }) },
    {
      title: 'A role the base doesn\'t have',
      method: 'PUT',
      path: `/users/${USER_ID}/roles`,
      headers: KEY,
      body: { roles: ['boss'] },
      status: 422,
      response: {
        data: null,
        error: {
          code: 'validation_failed',
          message: 'Some roles can\'t be given. Nothing was changed.',
          details: [{ field: 'roles', issue: 'This base has no role "boss".' }],
        },
        meta,
      },
    },
  ],
};

const BLOCK: DocEndpoint = {
  id: 'block-user',
  title: 'Block an app user',
  method: 'POST',
  path: '/users/{user}/block',
  summary: 'Signs the user out everywhere and stops them from logging in.',
  params: [USER_PARAM],
  notes: [SHARED, 'To take away access to this base only, set their roles to [].', NEEDS, MANAGER + ' Nor can they block someone who has a role on another base.', 'A pending user can\'t be blocked: 409 conflict.'],
  examples: [
    {
      title: 'Block',
      method: 'POST',
      path: `/users/${USER_ID}/block`,
      headers: KEY,
      status: 200,
      response: ok({
        ...USER,
        status: 'blocked',
        warning: 'The account is shared by every base of the workspace, so the user is blocked on all of them and signed out everywhere.',
      }),
    },
  ],
};

const UNBLOCK: DocEndpoint = {
  id: 'unblock-user',
  title: 'Unblock an app user',
  method: 'POST',
  path: '/users/{user}/unblock',
  summary: 'Lets a blocked user log in again.',
  params: [USER_PARAM],
  notes: [SHARED, NEEDS, MANAGER],
  examples: [
    {
      title: 'Unblock',
      method: 'POST',
      path: `/users/${USER_ID}/unblock`,
      headers: KEY,
      status: 200,
      response: ok({
        ...USER,
        warning: 'The account is shared by every base of the workspace, so the user can sign in on all of them again.',
      }),
    },
  ],
};

export const USERS_GROUP: DocGroup = { id: 'user-management', title: 'User management', endpoints: [LIST, CREATE, GET, SET_ROLES, BLOCK, UNBLOCK] };

export const USERS_SUMMARY = USERS_GROUP.endpoints.map((e) => ({ method: e.method, path: e.path, does: e.title }));
