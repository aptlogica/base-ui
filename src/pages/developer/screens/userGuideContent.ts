// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { DeveloperScreen } from '../../../types/developer';

// The text of Developer › Documentation › User guide, for people who don't write code. Use the words shown on
// the screens, and update a topic when its screen changes. **bold** is the only markup, and not in tables.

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
  steps?: { title: string; items: string[] }[];
  example?: string;
  /** Mistakes to avoid, and what doesn't work yet */
  careful?: string[];
  faq?: { q: string; a: string }[];
  /** The screen the topic is about */
  screen?: DeveloperScreen;
  needsAppLogin?: boolean;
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
    steps: [
      {
        title: 'Set up in this order',
        items: [
          'On **Overview**, turn on the API.',
          'On **Roles & rules**, choose who may read and write each table.',
          'On **Login settings**, choose how people sign up and sign in. Skip this if your app has no login.',
          'On **Test as user**, check that each kind of user sees only what they should.',
          'On **Overview**, copy the snippet under **Connect your app**, which has the public key in it, and give it to the person who builds your app.',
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
      { q: 'Who can open the Developer section?', a: 'Only owners and co-owners.' },
      {
        q: 'Why are some menu items locked?',
        a: 'They need the API or app login, which lets people sign in to your apps. Turn them on from Overview. If app login can’t be turned on there, ask the administrator of your SereniBase server.',
      },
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
        q: 'Does every request need an API key?',
        a: 'Yes, also when the user is logged in. Only the API’s documentation pages open without one.',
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
        ['This base', 'Where links in emails take people, and which websites your app runs on'],
      ],
    },
    steps: [
      {
        title: 'Before your app goes live',
        items: [
          'On **Sign-in & security**, decide if anyone may sign up. If you turn **Let people sign up** off, only people you add or invite can sign in.',
          'Turn **Verify email before sign-in** on if you want to be sure email addresses are real.',
          'On **This base**, add a redirect address. This is the page of your app that links in emails open. Ask your app builder for it.',
          'Select **Save changes**.',
        ],
      },
    ],
    example:
      'A company builds an app for its own staff. It turns **Let people sign up** off and invites each employee by email, so no outsider can register.',
    careful: [
      'The first three tabs apply to **every base in the workspace**. Only “This base” is for this base alone.',
      'Without a redirect address, you can’t invite users, and people can’t sign up while email verification is on.',
      'Removing a custom attribute from the user profile deletes its values for every user when you save.',
      '**Allowed origins** are saved but not enforced yet. Don’t rely on them to keep other websites out.',
    ],
    faq: [
      {
        q: 'What is “Access token lifetime”?',
        a: 'How long a login pass is valid before the app has to renew it. Apps can do this in the background, so users don’t notice. Leave it as it is unless your app builder asks for a change.',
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
    what: 'A role is a group of users, such as “customer” or “manager”. A rule says what that role may do with a table. Together they protect your data in every app that uses a public key.',
    table: {
      head: ['Built-in role', 'Who it is'],
      rows: [
        ['Anonymous', 'Anyone who uses your app without logging in'],
        ['Authenticated', 'Everyone who is logged in'],
      ],
    },
    steps: [
      {
        title: 'Set who may use a table',
        items: [
          'Open **Roles & rules**, pick the role on the left and find the table’s row.',
          'In the first box, choose what the role may **read**. In the second, what it may **write**: add, change and delete.',
          'Choose **None** for no access, or **All** for every record.',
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
      'In a shop, Anonymous may read Products, so visitors can browse. Only the “manager” role may write to Products. Anonymous has None on Orders, so visitors can’t see what others bought.',
    careful: [
      '**Own** (only the records a user created) does not work in apps yet: those requests are refused. Use None or All for now.',
      'What Anonymous may read, anyone with your app can read. Never open tables with personal data to it.',
      '**All** for write includes deleting any record in the table.',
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
    steps: [
      {
        title: 'Add someone',
        items: [
          'Open **App users** and select **Add user**.',
          'Choose **Invite by email** to let them choose their own password, or **Set a password** to choose it for them. They get a welcome email without the password, so give it to them yourself.',
          'Fill in their email address and choose their roles.',
          'Select **Send invite** or **Add user**.',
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
      'Roles are set per base. A manager here is not automatically a manager in another base.',
      'If you are not sure, block a user instead of deleting them. You can unblock them later.',
    ],
    faq: [
      {
        q: 'What does the “Email verified” column mean?',
        a: 'Whether the email address is confirmed. It doesn’t stop anyone: an **Active** user can sign in either way. Users you add with a password count as verified, unless you turn off **Mark added users as verified** in Login settings › Emails.',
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
          'Open **Test as user** and choose **Anonymous** or a user.',
          'Choose a table, then **Read** or **Write**.',
          'Select **Run test**.',
          'If the answer is **Allowed**, you see which role allows it. If it is **Denied**, you see which rules would allow it.',
        ],
      },
    ],
    example: 'Before launch, test Anonymous with Read on every table that holds personal data. Each answer should be Denied.',
    careful: ['With an **Own** rule, the test can say Allowed although apps still refuse that request for now. See Roles & rules.'],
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
    careful: ['A few 403s are normal: the rules are doing their job. A sudden rise can mean that a rule was changed by mistake.'],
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
      'With a rule for **Own** files, a user sees and changes only the files they uploaded.',
      'Deleting a folder that has files asks a second time, and then deletes the files for good.',
      'Folder names use lower-case letters, digits, - and _.',
    ],
    screen: 'storage',
    needsAppLogin: true,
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
        ['App login', 'The service that lets people sign up and sign in to your apps'],
        ['Base management API', 'A switch on Overview for programs that create, change and delete tables and fields, not only records'],
        ['Base URL', 'The web address where apps reach this base'],
        ['Header', 'A labelled line sent along with a request. The API key travels in one called X-Api-Key'],
        ['Public key', 'An API key that others may see. The rules limit what it can do'],
        ['Redirect address', 'The page of your app that a link in an email opens'],
        ['Request', 'One question or instruction from an app, such as “show me the products”'],
        ['Request ID', 'The number of one request. Support uses it to find what happened'],
        ['Revoke', 'Stop a key for good'],
        ['Role', 'A group of users with the same rights'],
        ['Schema', 'The structure of your data: the tables and fields, not the records in them'],
        ['SDK', 'A ready-made toolkit that helps programmers connect an app'],
        ['Secret key', 'An API key with full access to the data. For your own server only'],
        ['Server', 'A computer you control that runs programs in the background, out of sight of users'],
      ],
    },
  },
];
