// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { DeveloperScreen } from '../../../types/developer';
import { STEP_GUIDES } from './stepGuides';

// The text of Developer › Documentation › User guide, for people who don't write code. Use the words shown on
// the screens, and update a topic when its screen changes. **bold** is the only markup, and not in tables.
// The code of a topic is in userGuideCode.ts, by the same key.

export interface GuideTable {
  head: string[];
  rows: string[][];
}

export interface GuideTopic {
  key: string;
  title: string;
  /** What it is, in one or two sentences */
  what: string;
  /** When you need it */
  when?: string[];
  table?: GuideTable;
  /** Every setting of the screen: its default and what it does */
  settings?: { title: string; table: GuideTable }[];
  steps?: { title: string; items: string[] }[];
  example?: string;
  /** Mistakes to avoid, and what doesn't work yet */
  careful?: string[];
  faq?: { q: string; a: string }[];
  /** The screen the topic is about */
  screen?: DeveloperScreen;
  needsAppLogin?: boolean;
  /** One of the step-by-step guides (stepGuides.ts), which follow one job from start to end */
  stepByStep?: boolean;
}

export const GUIDE_TOPICS: GuideTopic[] = [
  {
    key: 'start',
    title: 'Start here',
    what: 'The Developer section lets other apps use the data in this base: a website, a mobile app or another system. The connection between them is called an **API**. You choose who gets in and what they may do.',
    when: [
      'You want a website or mobile app to show or save data in this base.',
      'You want another system, such as billing software, to exchange data with this base.',
      'If you only work in SereniBase itself, you don’t need this section.',
    ],
    table: {
      head: ['Think of your base as an office building', 'In SereniBase'],
      rows: [
        ['The building’s address', 'Base URL'],
        ['The entry pass an app shows at the door', 'API key'],
        ['The personal badge of a visitor', 'Access token, given when a user logs in'],
        ['The list of rooms each badge opens', 'Roles & rules'],
        ['The visitor book', 'Logs & usage'],
      ],
    },
    settings: [
      {
        title: 'Two Developer sections',
        table: {
          head: ['Section', 'What you set there', 'How to open it'],
          rows: [
            ['Workspace', 'App login on or off, Login settings, Roles & rules, App users, Test as user', 'Select Workspace settings at the top of a base’s Developer'],
            ['Base', 'The API on or off, API keys, API reference, Logs & usage, Request log, Storage API', 'Open Developer in the base'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Set up in this order',
        items: [
          'In the workspace’s Developer, on **Overview**, turn on app login. You do this once for the whole workspace.',
          'In this base’s Developer, on **Overview**, turn on the API.',
          'On **Roles & rules**, choose who may read and write each table.',
          'On **Login settings**, choose how people sign up and sign in. Skip this if your app has no login.',
          'On **Test as user**, check that each kind of user sees only what they should.',
          'Give the person who builds your app the **Base URL**, a public key and this guide. They start with **Your first app**.',
        ],
      },
    ],
    faq: [
      {
        q: 'Does turning on the API make my data public?',
        a: 'No. Every table starts locked for app users until you set rules. A secret key is different: it can reach everything, so only create one when you need it.',
      },
      {
        q: 'Can I turn the API off again?',
        a: 'Yes, on Overview, when app login is on too. Your apps stop working with this base until you turn it on again. Your data, keys, rules and app users are kept.',
      },
      {
        q: 'Can I send these guides to the person who builds my app?',
        a: 'Yes. Select **Download .md** on Documentation or API reference. The file has this guide, the Developer guide and the API reference, with the address of this base but no API key.',
      },
      { q: 'Who can open the Developer section?', a: 'Owners and co-owners. Workspace maintainers see the status, the logs and the API docs, but can’t change anything. This guide is open to everyone.' },
      {
        q: 'Why are some menu items locked?',
        a: 'They need the API or app login, which lets people sign in to your apps. Turn app login on in the workspace’s Developer, then the API on the base’s Overview. If app login can’t be turned on, ask the administrator of your SereniBase server.',
      },
    ],
    screen: 'overview',
  },
  ...STEP_GUIDES,
  {
    key: 'overview',
    title: 'Overview',
    what: 'The main switches: app login for the workspace, and the API of each base. It also shows the address of the API and what is left to set up.',
    settings: [
      {
        title: 'Workspace › Overview',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['App login', 'Off', 'Lets people sign in to your apps. Needed before a base can turn on its API. Turning it off stops every API of the workspace, also for secret keys'],
          ],
        },
      },
      {
        title: 'Base › Overview',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['API', 'Off', 'Opens this base to your apps. Turning it off stops them; keys, rules and users are kept'],
            ['Base URL', 'Made for you', 'The address your apps use. It never changes, also when you rename the base or turn the API off and on'],
            ['Base management API', 'Off', 'Lets your server create, change and delete tables and fields. Also needs a secret key that can change tables and fields, or a role that can'],
            ['User management API', 'Off', 'Lets your server add, list and block app users and set their roles. Also needs a secret key that can manage app users, or a role that can'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Follow the setup checklist',
        items: [
          '**API on**: the base answers requests.',
          '**Keys made**: there is at least one public and one secret key. You only need a secret key if you have a server.',
          '**Access rules set**: at least one role may use a table. Until then app users see nothing.',
          '**Rules in step with the login service**: if it says Pending, select **Sync now**.',
          '**Login settings saved**: you looked at them and saved them once.',
        ],
      },
    ],
    careful: [
      'Changing tables through the Base management API is for real: deleting a table or field also deletes its data.',
      'The documentation pages of the API (Swagger UI, ReDoc and the OpenAPI spec) show the names of your tables and fields, but no records. For a new base they are private. Bases from before this setting stay open to everyone with the address until you turn on **Private docs** on Documentation.',
      '**Services that need attention** names a service of your server that is missing or doesn’t answer, and what doesn’t work without it. Show it to the administrator of your server.',
    ],
    screen: 'overview',
  },
  {
    key: 'keys',
    title: 'API keys',
    what: 'An API key is an entry pass for an app or a server. Every request to this base must show one. There are two kinds: public and secret.',
    table: {
      head: ['', 'Public key (pk_)', 'Secret key (sk_)'],
      rows: [
        ['Use it in', 'A website or mobile app', 'Your own server only'],
        ['What it can do', 'Only what Roles & rules allow', 'Read and change every record; the rules don’t apply'],
        ['Can others see it?', 'Yes, that is fine', 'No, never. Treat it like a master password'],
        ['Can you see it again?', 'Copy it when you create it. Overview also shows one public key under Connect your app', 'No, it is shown once, when you create it'],
        ['Does a user have to log in?', 'Only for data that Anonymous may not see', 'No'],
      ],
    },
    settings: [
      {
        title: 'Settings of a new key',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['Name', 'Empty', 'Where the key is used, up to 80 characters. Only you see it'],
            ['Kind', 'The kind you select Add under', 'Public for apps, secret for servers. It can’t be changed later'],
            ['Expires', 'Never', 'Never, 30 days, 90 days or 1 year. An expired key stops working and can’t be extended: make a new one in time'],
            ['Can change tables and fields', 'Off', 'Secret keys only. Works while the Base management API is on'],
            ['Can manage app users', 'Off', 'Secret keys only. Works while the User management API is on'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Create a key',
        items: [
          'Open **API keys** and select **New key**.',
          'Give it a name that says where it is used, such as “Web app” or “Billing server”.',
          'Choose **Public key** or **Secret key**. If you are not sure, choose public.',
          'Choose when it expires, then select **Create key**.',
          'Copy the key now: the list shows only its first characters. Store a secret key somewhere safe, such as a password manager.',
        ],
      },
      {
        title: 'If a secret key leaks',
        items: [
          'Select **Revoke** next to the key right away. It stops working and can’t be turned back on.',
          'Create a new secret key and put it on your server. Your server can’t reach this base until it has the new key.',
        ],
      },
    ],
    example:
      'A shop has a website and a nightly stock update. The website uses a public key, so visitors only see what the rules allow. The stock update runs on the shop’s own server with a secret key, because it must change every product and nobody is there to log in.',
    careful: [
      'Never put a secret key in a website, a mobile app, an email or a chat message.',
      'Use a separate key for each app or server. You can then revoke one without stopping the others.',
      'Only select **Can change tables and fields** for a secret key that really needs it.',
      'Only select **Can manage app users** if your server must add or list users, change their roles or block them. It works while **User management API** is on in Overview. Blocking a user blocks them on every base of the workspace.',
    ],
    faq: [
      {
        q: 'How do I replace a key without stopping my app?',
        a: 'Create the new key first, put it in your app or server, and check that **Last used** changes for the new key. Then revoke the old one.',
      },
      {
        q: 'Does every request need an API key?',
        a: 'Yes, also when the user is logged in.',
      },
      {
        q: 'What is the difference between an API key and an access token?',
        a: 'The key says which app is calling. The access token says which person is logged in to that app. An app with a login sends both.',
      },
      {
        q: 'Can I use a public key without a login?',
        a: 'Yes. The request then counts as **Anonymous** and gets only what the Anonymous role may do.',
      },
      {
        q: 'Are there test keys?',
        a: 'No. Make a separate base for testing, with its own keys and records, so a mistake never touches real data. See **Go live**.',
      },
      {
        q: 'I lost my secret key. What now?',
        a: 'It can’t be shown again. Create a new one, use it on your server, then revoke the old one.',
      },
      {
        q: 'Is this the same as the secret keys in the server’s settings file (.env)?',
        a: 'No. Those belong to the SereniBase installation and are managed by its administrator. An API key belongs to one base and is made here.',
      },
    ],
    screen: 'keys',
  },
  {
    key: 'login',
    title: 'Login settings',
    what: 'Decide how people sign up and sign in to your apps, which emails they get and what you ask them when they register.',
    table: {
      head: ['Tab', 'What you set there'],
      rows: [
        ['Sign-in & security', 'Who may sign up, password rules, and how long people stay signed in'],
        ['Emails', 'The sender name, how long links in emails work, and the text of the emails users get'],
        ['User profile', 'What you ask for, such as a name, phone number or company'],
        ['Redirects & origins', 'Where links in emails take people, for each base, and which websites your apps run on'],
      ],
    },
    settings: [
      {
        title: 'Sign-in & security',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['App access: Every app', 'Default', 'Every user of the workspace can sign in to every app'],
            ['App access: Only apps where the user has a role', '—', 'Users need a role in the app, or to be given access to it. Works with up to 19 roles'],
            ['App access: Only apps the user was given', '—', 'You choose the apps of each user on App users. Someone who signs up gets the app they signed up in'],
            ['New users get', 'No roles', 'Roles given to everyone who signs up or is added. Users who already have an account keep their roles'],
            ['Anonymous rules also apply to signed-in users', 'On', 'Signed-in users can do everything visitors can, plus what their roles give'],
            ['Let people sign up', 'On', 'Off: only people you add or invite can sign in'],
            ['Verify email before sign-in', 'On', 'New users must open the link in an email first'],
            ['Minimum length', '10', 'Characters in a password, 8 to 128'],
            ['Require a letter and a digit', 'On', 'A password needs at least one of each'],
            ['Lock after failed sign-ins', '5', 'Wrong passwords before the account is locked for a while. 0 turns it off, 100 is the most'],
            ['Stay signed in for', '30 days', 'After this, users sign in again. 1 to 365 days'],
            ['Devices per user', '5', 'One more device signs out the oldest. 0 means no limit, 100 is the most'],
            ['Access token lifetime', '15 minutes', 'How long a login pass works before the app renews it. 1 to 1440 minutes'],
            ['In the access token: User details', 'All standard details', 'Which details apps can read in the token and get from /auth/userinfo. Custom attributes can be added; of a list, the token has the first value'],
            ['In the access token: Roles', 'Off', 'Apps can read the user’s roles in the token and from /auth/userinfo. A role you give or take away then counts once the token is renewed'],
          ],
        },
      },
      {
        title: 'Emails',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['Sender name', 'Set by the server', 'The name people see as the sender, up to 100 characters'],
            ['Mark invited users as verified', 'On', 'Opening the invite proves that the address is theirs'],
            ['Mark added users as verified', 'On', 'For users you add with a password'],
            ['Invite link', '7 days', 'How long it works, 1 to 30 days'],
            ['Verify email link', '7 days', 'How long it works, 1 to 30 days'],
            ['Reset password link', '1 hour', 'How long it works, 1 to 72 hours'],
            ['Texts of the emails', 'Built-in', 'Verify email, Reset password, Welcome and Invite. Use built-in goes back to our text'],
          ],
        },
      },
      {
        title: 'User profile: settings of a custom attribute',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['Name', 'Empty', 'Used by the app, such as company. A new name counts as a new attribute, so the old values are lost'],
            ['Required', 'Off', 'People can’t leave it empty'],
            ['On the sign-up form', 'On', 'Off: people don’t fill it in, you do, on App users'],
            ['Max length', 'No limit', 'The most characters in a value'],
            ['Values per user', '1', 'More than 1 for a list, such as tags'],
            ['Options', 'Free text', 'A list to choose from, one per line, up to 100'],
            ['Pattern', 'None', 'A regular expression that the value must match, for example for phone numbers'],
          ],
        },
      },
      {
        title: 'Redirects & origins',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['Redirect addresses', 'None', 'The pages of your app that links in emails open. Up to 20 for each base. Emails you send use the first one, marked Used in emails; your app can ask for another. http:// only for localhost'],
            ['Allowed origins', 'Any website', 'The websites whose pages may use a public key, up to 20. Once there is one, every other website is refused'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Before your app goes live',
        items: [
          'On **Sign-in & security**, decide if anyone may sign up. If you turn **Let people sign up** off, only people you add or invite can sign in.',
          'Turn **Verify email before sign-in** on if you want to be sure email addresses are real.',
          'On **Redirects & origins**, choose the base and add a redirect address. This is the page of your app that links in emails open. Ask your app builder for it.',
          'Select **Save changes**.',
        ],
      },
      {
        title: 'Limit who may use which app',
        items: [
          'On **Sign-in & security**, find **App access** and choose who may use each app.',
          'Read how many people would lose access. If that is not what you want, choose **Give current users access, then change**.',
          'New users then need a role or access, depending on your choice. Give it on **App users**.',
        ],
      },
      {
        title: 'Write your own emails',
        items: [
          'On **Emails**, select **Edit** next to the email.',
          'Write the subject and the text. The text is HTML; ask your app builder if you want more than plain sentences.',
          'Put {{link}} where the button or link goes. You can also use {{first_name}}, {{workspace}} and {{expires_in}}.',
          'Check the preview, select **Apply**, then **Save changes**.',
        ],
      },
    ],
    example:
      'A company builds an app for its own staff. It turns **Let people sign up** off and invites each employee by email, so no outsider can register.',
    careful: [
      'These settings apply to **every base in the workspace**. Only redirect addresses are set for each base.',
      'Default roles, the Anonymous setting and allowed origins used to be set for each base. If the screen says that each base still uses its own value, save them once to use one value everywhere.',
      'Without a redirect address, you can’t invite users, and people can’t sign up while email verification is on.',
      'Removing a custom attribute from the user profile deletes its values for every user when you save.',
      '**Allowed origins** stop other websites from using your public key in a browser. They don’t stop a program that isn’t a browser, so the rules must still protect your data. Remember to add localhost while you develop.',
    ],
    faq: [
      {
        q: 'What is “Access token lifetime”?',
        a: 'How long a login pass is valid before the app has to renew it. Apps can do this in the background, so users don’t notice. Leave it as it is unless your app builder asks for a change.',
      },
      {
        q: 'Should I put roles in the access token?',
        a: 'Only if your app needs them, for example to hide a button. The rules work without it. While it is on, a role you take away keeps working until the user’s token is renewed, 15 minutes at most unless you changed the lifetime. When you turn it on, users who are signed in may be refused for as long. Blocking a user still works at once.',
      },
      {
        q: 'What does “Lock after failed sign-ins” do?',
        a: 'It locks an account for a while after too many wrong passwords, to stop people from guessing. 0 turns it off.',
      },
    ],
    screen: 'login',
    needsAppLogin: true,
  },
  {
    key: 'rules',
    title: 'Roles & rules',
    what: 'A role is a group of users, such as “customer” or “manager”. A rule says what that role may do with a table. Together they protect your data in every app that uses a public key. Roles are one list for the workspace; each base has its own rules for them.',
    table: {
      head: ['Built-in role', 'Who it is'],
      rows: [
        ['Anonymous', 'Anyone who uses your app without logging in'],
        ['Authenticated', 'Everyone who is logged in'],
      ],
    },
    settings: [
      {
        title: 'What you can choose for a table',
        table: {
          head: ['Choice', 'Read', 'Write'],
          rows: [
            ['None', 'The role can’t see the records', 'The role can’t add, change or delete'],
            ['Own', 'Only records that the user created', 'Add records, and change and delete only their own'],
            ['All', 'Every record', 'Add records, and change and delete every record'],
          ],
        },
      },
      {
        title: 'What you can choose for a storage folder',
        table: {
          head: ['Choice', 'Download', 'Upload'],
          rows: [
            ['None', 'The role can’t see or download files', 'The role can’t upload or delete'],
            ['Own', 'Only files that the user uploaded', 'Upload files, and replace and delete only their own'],
            ['All', 'Every file', 'Upload files, and replace and delete every file'],
          ],
        },
      },
      {
        title: 'Settings of a role',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['Name', 'Empty', 'Up to 40 characters. Renaming keeps its users and rules, but tell your app builder: code may use the name'],
            ['Description', 'Empty', 'A note for yourself'],
            ['New users get this role', 'Off', 'Everyone who signs up from now on gets it, in every app'],
            ['Management: User management', 'Off', 'Its users can invite, list and block app users and change their roles from your app, up to what their own roles allow. Set for each base. Works while the User management API is on'],
            ['Management: Base management', 'Off', 'Its users can create, change and delete tables and fields from your app. Deleting a table deletes its records. Set for each base. Works while the Base management API is on'],
            ['Anonymous rules also apply to signed-in users', 'On', 'Shown at the Anonymous role. Signed-in users can do everything visitors can, plus what their roles give'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Set who may use a table',
        items: [
          'Open **Roles & rules** in the workspace’s Developer, go to **Rules of each base** and choose the base.',
          'Pick the role on the left and find the table’s row.',
          'In the first box, choose what the role may **read**. In the second, what it may **write**: add, change and delete.',
          'Choose **None** for no access, **Own** for only the records a user created, or **All** for every record.',
          'Select **Save rules**, then check the result on **Test as user**.',
        ],
      },
      {
        title: 'Make your own role',
        items: [
          'Select **New role** and name it, for example “manager”.',
          'Set its rules and save. To set many tables at once, tick them first.',
          'Give it to people on **App users**. To give it to everyone who signs up, turn on **New users get this role**.',
        ],
      },
    ],
    example:
      'In a shop, Anonymous may read Products, so visitors can browse. Only the “manager” role may write to Products. Anonymous has None on Orders. Customers have Own for both read and write on Orders, so each customer sees and changes only their own orders.',
    careful: [
      'Set **Own** for both read and write. A record gets an owner only when it is added by a user whose write rule is Own. Someone with Own for read and All for write doesn’t see the records they add.',
      'Records added in SereniBase itself or with a secret key have no owner. Users with **Own** don’t see them.',
      'With **Own** on a table, apps can’t reach its records through a link from another table. They have to ask for that table itself.',
      'A new table is locked for every role until you set its rules.',
      'What Anonymous may read, anyone with your app can read. Never open tables with personal data to it.',
      '**All** for write includes deleting any record in the table.',
      'Saved rules apply to the next request. Nobody has to sign in again.',
      'Rules don’t limit secret keys.',
    ],
    faq: [
      {
        q: 'A user has two roles. Which one counts?',
        a: 'Both. The user may do everything that at least one of their roles allows. Every signed-in user also has Authenticated.',
      },
      {
        q: 'What does “Anonymous rules also apply to signed-in users” do?',
        a: 'When it is on, people who log in keep everything visitors can do, and get what their roles allow on top. When it is off, only their roles count.',
      },
      { q: 'A table says “Pending”. What do I do?', a: 'Select **Sync now**. The table can’t be given rules until then.' },
      {
        q: 'Can I set the rules for just one table?',
        a: 'Yes. Open that table’s settings and choose **API access**. They are the same rules, so a change in one place shows in the other.',
      },
    ],
    screen: 'rules',
    needsAppLogin: true,
  },
  {
    key: 'users',
    title: 'App users',
    what: 'The people who sign in to your apps. They are not SereniBase members: an app account doesn’t open this workspace, only the apps you connect to it.',
    table: {
      head: ['Status', 'Meaning'],
      rows: [
        ['Active', 'Can sign in'],
        ['Pending', 'Invited or just signed up. Can’t sign in until they confirm'],
        ['Blocked', 'Can’t sign in'],
      ],
    },
    settings: [
      {
        title: 'What you can do for a user',
        table: {
          head: ['Action', 'What it does', 'Works on'],
          rows: [
            ['Edit', 'Name, email and profile. They sign in with the new email from then on', 'Every base'],
            ['Roles', 'What they may do. The rules of each base say what a role allows there', 'Every base, or one base'],
            ['Apps', 'Which apps they may use. Counts when App access is not Every app', 'Each app'],
            ['Sign out everywhere', 'Ends their login on every device. They can sign in again', 'Every base'],
            ['Send password reset', 'Emails a link to choose a new password', 'Every base'],
            ['Send invite or verification again', 'Emails a new link', 'Every base'],
            ['Activate', 'Lets a pending user sign in without the email', 'Every base'],
            ['Block', 'Signs them out and stops them from signing in, until you unblock them', 'Every base'],
            ['Delete', 'Removes the account for good. Records they created stay', 'Every base'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Add someone',
        items: [
          'Open **App users** and select **Add user**.',
          'Choose **Invite by email** to let them choose their own password, or **Set a password** to choose it for them. They get a welcome email without the password, so give it to them yourself.',
          'Fill in their email address and choose their roles.',
          'Select **Send invite** or **Add user**.',
          'To add up to 50 people at once, choose **Several users** and paste their emails, separated by commas. They all get the same roles, and you see what happened to each email.',
        ],
      },
      {
        title: 'Help someone who can’t sign in',
        items: [
          'Search for their email address and select their row.',
          'Look at their status. If it is **Pending**, send the email again or activate them. The panel also tells you if the last email could not be sent.',
          'If they forgot their password, select **Send password reset**.',
        ],
      },
    ],
    example:
      'An employee leaves the company. Block their account: they are signed out on every device and can’t sign in again, but their account is kept.',
    careful: [
      'An account works for **every base in the workspace**. Blocking or deleting someone affects all your apps.',
      'Roles you choose in the workspace’s Developer are given in every base. Your own server gives roles in one base only.',
      'What a role allows can differ: the rules are set for each base.',
      'Before you send an email with a link, the panel shows the address it opens. With several apps, choose the right one under **Links in emails open**.',
      'If you are not sure, block a user instead of deleting them. You can unblock them later.',
    ],
    faq: [
      {
        q: 'What does the “Email verified” column mean?',
        a: 'Whether the email address is confirmed. It doesn’t stop anyone: an **Active** user can sign in either way. Users you add with a password count as verified, unless you turn off **Mark added users as verified** in Login settings › Emails.',
      },
      {
        q: 'Can users change their own name and password?',
        a: 'Yes, if your app has a page for it: see the code above. A new password logs them out on every other device. Their email can only be changed by you.',
      },
      {
        q: 'Can my own server add users and give them a role?',
        a: 'Yes. Turn on **User management API** on Overview, then create a secret key with **Can manage app users**. Your server can then add users with a role, list them, change their roles and block them. The person who builds your app finds the details in API reference.',
      },
      {
        q: 'Can people choose their own role when they sign up?',
        a: 'No, or anyone could make themselves an admin. New users get the roles you choose on **Roles & rules** with **New users get this role**. If people must choose, for example buyer or seller, your own server checks the choice and adds them with that role.',
      },
    ],
    screen: 'users',
    needsAppLogin: true,
  },
  {
    key: 'test',
    title: 'Test as user',
    what: 'Check what a visitor or a particular user may do, without logging in as them.',
    when: ['You changed a rule and want to be sure it works.', 'A user says they can’t see something.', 'Your app is about to go live.'],
    steps: [
      {
        title: 'Run a test',
        items: [
          'Open **Test as user** in the workspace’s Developer, choose the base, then **Anonymous** or a user.',
          'Choose a table, then **Read** or **Write**.',
          'Select **Run test**.',
          'If the answer is **Allowed**, you see which role allows it and, for Read, the first rows. If it is **Denied**, you see which rules would allow it.',
        ],
      },
    ],
    example: 'Before launch, test Anonymous with Read on every table that holds personal data. Each answer should be Denied.',
    careful: [
      'With an **Own** rule, Allowed means: for the records this user created. The rows shown below the answer are the ones they would see.',
      'The test doesn’t use an API key. If your app is refused although the test says Allowed, check the key and see Fix a problem.',
    ],
    faq: [{ q: 'Does a Write test change my data?', a: 'No. It only checks the rules.' }],
    screen: 'test',
    needsAppLogin: true,
  },
  {
    key: 'logs',
    title: 'Logs & usage',
    what: 'See how much your apps use this base and which requests failed. **Logs & usage** has the totals and recent requests. **Request log**, also in the menu, shows each request in full detail.',
    table: {
      head: ['Number', 'Meaning', 'What to do'],
      rows: [
        ['200 or 201', 'It worked', 'Nothing'],
        ['401', 'The API key is missing or wrong, or the login has expired', 'Check the key on API keys, or sign in again'],
        ['403', 'The key or the rules don’t allow it', 'Check Roles & rules'],
        ['404', 'The table or record doesn’t exist', 'Check if it was renamed or deleted'],
        ['422', 'The data doesn’t fit, such as text in a number field', 'Correct the value'],
        ['429', 'Too many requests in a short time', 'Wait a moment and try again'],
        ['500 or higher', 'Something went wrong on the server', 'Try again. If it keeps happening, send the request ID to support'],
      ],
    },
    settings: [
      {
        title: 'Filters',
        table: {
          head: ['Filter', 'What it shows'],
          rows: [
            ['Time range', 'Last hour, last 24 hours or last 7 days'],
            ['Outcome', 'All requests, denied (403), server errors (500) or everything at error level'],
            ['Method', 'GET reads, POST adds, PATCH and PUT change, DELETE deletes'],
            ['Table', 'Requests for one table'],
            ['Search', 'Any text, such as a request ID. Press Enter to search'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Find out why something failed',
        items: [
          'Open **Logs & usage** and choose a time range that includes the problem.',
          'Narrow the list by outcome or table.',
          'Select the request. You see what went wrong and often a suggestion to fix it.',
          'If you need help, copy the **request ID** and send it along.',
        ],
      },
    ],
    careful: [
      'A few 403s are normal: the rules are doing their job. A sudden rise can mean that a rule was changed by mistake.',
      'Requests are kept for 14 days, unless the administrator of your server chose otherwise.',
      'For failed requests the log can also hold the data that was sent. Passwords, tokens and keys are hidden, but other personal data is not.',
    ],
    faq: [
      {
        q: 'My request isn’t in the list. Why?',
        a: 'New requests show up after a few seconds. Refresh the list, and check that the time range is long enough.',
      },
    ],
    screen: 'logs',
  },
  {
    key: 'storage',
    title: 'Storage API',
    what: 'Let your apps upload and download files, such as photos or invoices. Files are kept in folders, and each folder has its own rules.',
    settings: [
      {
        title: 'Settings',
        table: {
          head: ['Setting', 'Default', 'What it does'],
          rows: [
            ['Storage API', 'Off', 'Off: apps can’t use files. Files already stored are kept'],
            ['Upload files', 'On', 'Apps may add and replace files'],
            ['Download files', 'On', 'Apps may list and download files'],
            ['Delete files', 'Off', 'Apps may delete files'],
            ['Largest file', '10 MB', 'The largest file an app may upload, 1 to 32 MB'],
            ['Allowed file types', 'Any type', 'MIME types such as image/png or application/pdf, or image/* for every image'],
            ['Folders', 'None', 'Up to 40 characters: lower-case letters, digits, - and _. Each folder has its own rules'],
            ['Public (on a folder)', 'Off', 'On: anyone can open the folder’s files without a key or login. Use it only for files everyone may see, such as logos'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Prepare a folder',
        items: [
          'Open **Storage API** and turn it on.',
          'Choose if apps may upload, download and delete files, and set the largest file size.',
          'Select **Save changes**.',
          'Under **Folders**, add a folder, such as “invoices”.',
          'Select **Folder rules** to choose who may download from it and upload to it.',
        ],
      },
    ],
    careful: [
      'A file can be up to 32 MB. Every file is checked for viruses before it is stored.',
      'Everyone who has or guesses the address can open a file in a public folder. The folder rules then only cover listing, uploading and deleting.',
      'A link made with **link=true** opens the file for anyone who has it, for up to an hour.',
      'The switches count for secret keys too. A secret key only skips the folder rules.',
      'The type of a file is read from its content, so renaming a file doesn’t get it past the allowed types.',
      'There are no public links to files: every download needs a key and, depending on the rules, a login.',
      'With a rule for **Own** files, a user sees and changes only the files they uploaded.',
      'Deleting a folder that has files asks a second time, and then deletes the files for good.',
      'Folder names use lower-case letters, digits, - and _.',
    ],
    screen: 'storage',
    needsAppLogin: true,
  },
  {
    key: 'frontend',
    title: 'Connect a frontend',
    what: 'For the person who builds your website or mobile app. A frontend runs on the user’s own device, so it uses the **public key** and Roles & rules protect the data.',
    table: {
      head: ['You need', 'Where to find it'],
      rows: [
        ['Base URL', 'Base › Overview'],
        ['Public key (pk_)', 'Base › API keys'],
        ['Names of tables and fields', 'Base › API reference, or the tables themselves. Upper and lower case count'],
        ['A redirect address, if people sign up, are invited or reset passwords', 'Workspace › Login settings › Redirects & origins'],
      ],
    },
    careful: [
      'Never put a secret key in a frontend, also not in a build setting such as VITE_ or NEXT_PUBLIC_. Everyone can read it there.',
      'Hiding a button is not protection. What users may do is decided by Roles & rules, so test those.',
      'The helper keeps the access token in memory, and the refresh token until the tab is closed. Don’t put them in localStorage, where a harmful script finds them long after. Every script on your page can still use the login while the page is open, so only load scripts you trust.',
      'Tables and fields can also be named by ID (tbl_… and fld_…). Use IDs if your app must keep working when someone renames a table.',
      'Server-side code of Next.js, Nuxt and the like is a backend: see Connect a backend.',
    ],
    faq: [
      {
        q: 'Is there a ready-made library?',
        a: 'Yes, for JavaScript and TypeScript: **@serenibase/js**. It signs users in, renews their login, and reads and saves records and files, so you don’t need the helper file on this page. Its documentation is under **SDK** on the Documentation screen, and at **/guide/sdk** on this server.',
      },
      {
        q: 'Does the browser block the requests (CORS)?',
        a: 'No, as long as **Allowed origins** in Login settings is empty. If your app’s address isn’t on that list, the answer is a 403 that says so: add it, and http://localhost:3000 or whichever address you develop on.',
      },
      {
        q: 'Can I use this in React Native or Flutter?',
        a: 'Yes, with the same requests. Keep the refresh token in the phone’s secure storage instead of sessionStorage.',
      },
      {
        q: 'Where are all the filters, operators and field types?',
        a: 'In **API reference**, in the menu of the base, with an example of each.',
      },
    ],
    screen: 'reference',
  },
  {
    key: 'backend',
    title: 'Connect a backend',
    what: 'For the person who builds your own server, or connects another system such as billing software. A backend uses a **secret key**, which reads and changes every record.',
    when: [
      'A program runs without a user, such as a nightly import.',
      'Something must not happen in the browser, such as a payment or a price calculation.',
      'You want to add app users or change tables from your own system.',
    ],
    table: {
      head: ['You need', 'Where to find it'],
      rows: [
        ['Base URL', 'Base › Overview'],
        ['Secret key (sk_)', 'Base › API keys. Shown once, when you create it'],
        ['User management API or Base management API, only if you use them', 'Base › Overview, and the matching permission on the key'],
      ],
    },
    careful: [
      'Keep the secret key in your server’s environment settings or a secrets manager, not in your code or Git.',
      'Rules don’t limit a secret key. Check on your server what each person may do before you read or save something for them.',
      'Requests that add records can be sent again safely with an **Idempotency-Key**. It is remembered for 24 hours.',
      'A bulk request saves all of its records or none, and takes up to 100. Links are saved together with their records.',
    ],
    faq: [
      {
        q: 'Is there a ready-made library?',
        a: 'Yes, for JavaScript and TypeScript: **@serenibase/js**. It runs in Node.js too, and repeats a request only when nothing can be saved twice. Its documentation is under **SDK** on the Documentation screen, and at **/guide/sdk** on this server.',
      },
      {
        q: 'Can SereniBase call my server when a record changes?',
        a: 'Not yet. Ask for the changes from time to time instead: see **Lists, search and paging**.',
      },
      {
        q: 'Can I generate a client for another language?',
        a: 'Yes. Download the **OpenAPI spec** on Documentation and use it with a generator for your language. There is a Postman collection too.',
      },
    ],
    screen: 'keys',
  },
  {
    key: 'fix',
    title: 'Fix a problem',
    what: 'What the most common errors mean and how to solve them. Each error has a code, which your app builder sees and which is also on Logs & usage.',
    table: {
      head: ['Error', 'Number', 'What to do'],
      rows: [
        ['unauthorized', '401', 'The API key is missing, revoked, expired or from another base. Check it on API keys'],
        ['invalid_token', '401', 'The login has expired. The app must renew it, or the user signs in again'],
        ['invalid_credentials', '401', 'Wrong email or password. After several wrong passwords the account is locked for a while, and the right password gives this too: wait, or send a password reset'],
        ['forbidden', '403', 'The rules don’t allow it: select the request on Logs & usage to see which rule is missing. If the message names a website, add it to Allowed origins. If it names app login, turn it on in the workspace’s Developer'],
        ['redirect_not_allowed', '400', 'The app asked for an address that isn’t saved. Add it in Login settings, exactly as the app sends it'],
        ['invalid_one_time_token', '400', 'The email link was used already or has expired. Send a new one'],
        ['password_policy_violation', '400', 'The new password is too weak. The message names the rule'],
        ['account_setup_incomplete', '403', 'The user didn’t confirm their email or choose a password yet. Send the email again'],
        ['user_disabled', '401 or 403', 'The user is blocked. Unblock them on App users'],
        ['record_changed', '409', 'Someone else changed the record in the meantime. The app reads it again and repeats the change'],
        ['app_access_required', '403', 'The user may not use this app. Give access on App users, or change App access'],
        ['feature_disabled', '403', 'The Storage API, Base management API or User management API is off, or one of the storage switches'],
        ['signup_disabled', '403', 'Let people sign up is off in Login settings'],
        ['not_found', '404', 'The table or record was renamed or deleted, the API is off, or the record isn’t the user’s own'],
        ['no_redirect_address', '409', 'Add a redirect address in Login settings › Redirects & origins'],
        ['user_exists', '409', 'There is already an account with this email, maybe from another base. Give it a role instead'],
        ['payload_too_large', '413', 'More than 100 records in one request, or the file is over the largest size'],
        ['validation_failed', '422', 'A value doesn’t fit its field. The details name the field. For files: the type isn’t allowed, or a virus was found'],
        ['rate_limited', '429', 'Too many requests. Wait as long as the answer says in Retry-After'],
        ['query_timeout', '503', 'A search took over 10 seconds. Ask for fewer records or a narrower filter'],
        ['unavailable', '503', 'A service is busy or down for a moment. Try again. If it stays, tell your administrator'],
      ],
    },
    settings: [
      {
        title: 'Limits',
        table: {
          head: ['What', 'Limit'],
          rows: [
            ['Requests from a visitor who isn’t logged in', '60 a minute for each internet address, unless your administrator changed it'],
            ['Requests from a logged-in user', '120 a minute, unless your administrator changed it'],
            ['Requests with a secret key', '600 a minute for each key, unless your administrator changed it'],
            ['Sign-ins, sign-ups and email requests', '20 a minute for each base and internet address'],
            ['Records in one answer', '50, or up to 200 when the app asks for it'],
            ['Records saved in one request', '100'],
            ['Conditions in one filter', '50'],
            ['Tables in one base', '200'],
            ['Fields in one table', '200'],
            ['File size', '10 MB, or up to 32 MB'],
            ['Time for one search', '10 seconds'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'An app user sees no data',
        items: [
          'Run **Test as user** with this user and the table.',
          'If it says **Denied**, set a rule for one of their roles, or give them a role that has one.',
          'If it says **Allowed** but shows no rows, the rule is probably **Own** and the records have no owner. See Roles & rules.',
          'If the test is fine, look up the request on **Logs & usage**. A 401 means that the key or the login is the problem, not the rules.',
        ],
      },
      {
        title: 'An email doesn’t arrive',
        items: [
          'Ask them to check their spam folder.',
          'Open the user on **App users**. It shows if the last email is waiting, was sent or failed.',
          'Check that the base has a redirect address. Without one, emails with a link aren’t sent.',
          'Send it again. If it fails, ask the administrator of your SereniBase server to check the email settings.',
        ],
      },
      {
        title: 'Check before you go live',
        items: [
          'Follow the guide **Go live**. The most important checks:',
          'Test **Anonymous** with Read and Write on every table with personal data. Each answer should be Denied.',
          'Make sure that no secret key is in your website or app.',
          'Add the redirect address of the live app, not of a test version, as the first one. Then try sign-up and password reset with a real email address.',
          'Turn off **Base management API** and **User management API** if no server uses them.',
          'Revoke keys that you made for testing.',
        ],
      },
    ],
    screen: 'logs',
  },
  {
    key: 'words',
    title: 'Words explained',
    what: 'The technical words you meet in the Developer section, in plain language.',
    table: {
      head: ['Word', 'Meaning'],
      rows: [
        ['Access token', 'A temporary pass an app gets when a user logs in. It shows who the user is'],
        ['Anonymous', 'Someone who uses your app without logging in'],
        ['API', 'The way one program asks another for data'],
        ['API key', 'The entry pass that an app or server shows with every request'],
        ['App access', 'The setting that says which users may use which app'],
        ['Backend', 'The part of an app that runs on a server, where users can’t see it'],
        ['App login', 'The service that lets people sign up and sign in to your apps'],
        ['Base management API', 'A switch on Overview for programs that create, change and delete tables and fields, not only records'],
        ['Base URL', 'The web address where apps reach this base'],
        ['Environment setting', 'A value kept on a server outside the code, such as a secret key'],
        ['Frontend', 'The part of an app that users see, in their browser or on their phone'],
        ['Header', 'A labelled line sent along with a request. The API key travels in one called X-Api-Key'],
        ['Origin', 'The address of a website without the page, such as https://app.example.com'],
        ['One-time token', 'The code in an email link. It works once and only for a limited time'],
        ['Owner of a record', 'The app user it belongs to: who created it, or who an owner or your server chose. Rules with Own use it'],
        ['Public key', 'An API key that others may see. The rules limit what it can do'],
        ['Redirect address', 'The page of your app that a link in an email opens'],
        ['Request', 'One question or instruction from an app, such as “show me the products”'],
        ['Request ID', 'The number of one request. Support uses it to find what happened'],
        ['Revoke', 'Stop a key for good'],
        ['Role', 'A group of users with the same rights'],
        ['Schema', 'The structure of your data: the tables and fields, not the records in them'],
        ['Secret key', 'An API key with full access to the data. For your own server only'],
        ['Server', 'A computer you control that runs programs in the background, out of sight of users'],
      ],
    },
  },
];
