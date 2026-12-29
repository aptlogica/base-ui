// Copyright (c) 2026 Aptlogica Technologies Private Limited
// SPDX-License-Identifier: MIT
// Websites: https://www.aptlogica.com | https://www.serenibase.com
// Support: support@aptlogica.com | support@serenibase.com
import type { GuideTopic } from './userGuideContent';

// The step-by-step guides of Developer › Documentation: each follows one job from start to end, for someone who has
// not used SereniBase before. Each has what it is for, who does what, the steps, how to test it and what to do when
// it fails. Words first; the code is in stepGuidesCode.ts, by the same key.

const WHO = ['Who', 'Does what'];
const PROBLEM = ['What you see', 'What to do'];

export const STEP_GUIDES: GuideTopic[] = [
  {
    key: 'first-app',
    title: 'Your first app',
    stepByStep: true,
    what: 'From an empty folder to a page where people log in and see a list of records. It takes one HTML file and no server of your own.',
    table: {
      head: WHO,
      rows: [
        ['Owner', 'Turns on app login and the API, makes a public key, sets one rule and adds a test user'],
        ['Frontend', 'One HTML page, and the helper file serenibase.js'],
        ['SereniBase', 'Checks the key, the login and the rules, and sends the records'],
      ],
    },
    steps: [
      {
        title: 'In SereniBase',
        items: [
          'In the workspace’s Developer, on **Overview**, turn on app login.',
          'In the base’s Developer, on **Overview**, turn on the API and copy the **Base URL**.',
          'On **API keys**, make a **public key** and copy it.',
          'On **Roles & rules**, give **Authenticated** the choice **All** for reading the table Orders, or any table you have.',
          'On **App users**, add a user with **Set a password**. Use your own email address.',
        ],
      },
      {
        title: 'On your computer',
        items: [
          'Make a folder with the two files below: **serenibase.js** from **Connect a frontend**, and **index.html**.',
          'If you read this in a base’s Documentation, the address and the key are filled in already. If not, put yours in serenibase.js.',
          'Open a terminal in the folder and run **npx serve**. Opening the file by double-clicking doesn’t work: browsers don’t load modules that way.',
          'Open the address it shows, log in with the test user, and see the records.',
        ],
      },
      {
        title: 'Test it',
        items: [
          'Log in with a wrong password. The page must say so.',
          'Log out. The list must be gone.',
          'Open **Logs & usage** in the base. You see each request your page made.',
        ],
      },
    ],
    settings: [
      {
        title: 'When it fails',
        table: {
          head: PROBLEM,
          rows: [
            ['unauthorized (401)', 'The key is wrong or from another base'],
            ['forbidden (403)', 'The rule is missing. Select the request on Logs & usage to see which one'],
            ['An empty list', 'The table has no records, or the rule is Own and the records belong to nobody'],
            ['not_found (404)', 'The table has another name. Upper and lower case count'],
            ['Failed to fetch', 'The Base URL is wrong, or the server is not running'],
          ],
        },
      },
    ],
    screen: 'overview',
  },
  {
    key: 'email-links',
    title: 'Email links',
    stepByStep: true,
    what: 'How people confirm their email, reset their password and accept an invite. The **redirect address** is a page in your own frontend. SereniBase emails a link to it, and the page shows the right message or form. You don’t need a backend: the page uses only the public key.',
    table: {
      head: WHO,
      rows: [
        ['Owner', 'Saves the redirect address in the workspace’s Login settings, under Redirects & origins. Sends invites from App users'],
        ['Frontend', 'Has the sign-up and “Forgot password?” forms, and one callback page'],
        ['SereniBase', 'Makes the token, sends the email, checks the token, and saves the password or confirms the email'],
      ],
    },
    steps: [
      {
        title: 'The steps',
        items: [
          'Make one page in your app, for example **myapp.com/callback**.',
          'Save its address in **Login settings › Redirects & origins**, without a token or type. Save the address you use while developing too, such as **http://localhost:3000/callback**.',
          'In your sign-up and “Forgot password?” requests, send the address as **redirect_url**. It must be exactly one of the saved addresses. Without it, the first address is used.',
          'The user signs up, asks for a password reset, or you invite them. SereniBase sends the email.',
          'The user selects the link. Your page opens with a **token** and a **type** in its address.',
          'The page looks at the type, shows the right message or form, and sends the token back. See the table below.',
          'The page sends the user to your login page. They aren’t logged in automatically.',
        ],
      },
      {
        title: 'Test it',
        items: [
          'Sign up with your own email address and open the link. Then log in.',
          'Open the same link again. Your page must say that it was used already, and offer a new one.',
          'Use “Forgot password?” and log in with the new password.',
          'Invite a second address of yours from **App users**.',
        ],
      },
    ],
    settings: [
      {
        title: 'What the page does for each type',
        table: {
          head: ['Type', 'The page shows', 'It calls'],
          rows: [
            ['verification', '“Email confirmed”', '/auth/verify-email with the token'],
            ['password-reset', 'A form for a new password', '/auth/password with the token and the new password'],
            ['invite', '“Welcome, choose a password”', '/auth/password with the token and the new password'],
          ],
        },
      },
      {
        title: 'When it fails',
        table: {
          head: PROBLEM,
          rows: [
            ['no_redirect_address', 'No address is saved for this base. The owner adds one'],
            ['redirect_not_allowed', 'The redirect_url you sent isn’t saved. Compare them letter by letter, also the / at the end'],
            ['invalid_one_time_token', 'The link was used already or has expired. Offer a new email; for an invite, the owner sends it again'],
            ['password_policy_violation', 'The password is too weak. Show the message: it names the rule'],
            ['account_setup_incomplete', 'The user logs in before they confirmed their email or chose a password. Offer to send the email again'],
            ['No email arrives', 'Look in the spam folder, then at the user on App users: it shows if the email failed'],
          ],
        },
      },
    ],
    careful: [
      'Two requests **send** an email: /auth/forgot-password and /auth/resend-verification. Two **use** the token from it: /auth/password and /auth/verify-email.',
      'A token works once. Reset links work for 1 hour, confirmation and invite links for 7 days, unless the owner changed that.',
      'The answer to “Forgot password?” is the same whether or not the account exists. So show “If this email has an account, we sent a link”.',
      'In React’s development mode an effect can run twice. Call /auth/verify-email only once, or the second call says that the link was used already.',
      'Emails you send from App users open the first address, marked **Used in emails**. Put the address of your live app first before launch.',
    ],
    screen: 'login',
    needsAppLogin: true,
  },
  {
    key: 'which-key',
    title: 'Which key do I use?',
    stepByStep: true,
    what: 'If users can see the code, use the **public key**. If only your own server runs it, you may use a **secret key**. When you are not sure, use the public key.',
    table: {
      head: ['Where your code runs', 'Key'],
      rows: [
        ['A website, React, Vue or Angular', 'Public'],
        ['A mobile or desktop app', 'Public'],
        ['A browser extension', 'Public'],
        ['Your own server, or a scheduled job on it', 'Secret'],
        ['Server code of Next.js, Nuxt and the like', 'Secret, or public with the user’s token when the rules should apply'],
        ['A tool such as Postman, on your own computer', 'Either'],
      ],
    },
    when: [
      '**Why the public key is safe:** it only says which app is calling. What the caller may do comes from Roles & rules, and every table is locked until you set them.',
      '**Why the secret key is not:** it skips every rule. Whoever has it can read, change and delete all records of the base.',
    ],
    steps: [
      {
        title: 'Test it',
        items: [
          'Open your live website, then the browser’s developer tools (F12), and search all files for **sk_live_**. There must be no result.',
          'With only the public key, ask for a private table, as in the code of **Test as user**. The answer must be 403.',
        ],
      },
      {
        title: 'If a secret key was in your website',
        items: ['**Revoke** it on API keys right away. Removing it from the code is not enough: others may have copied it.', 'Look on **Logs & usage** for requests you don’t know.', 'Make a new one and keep it on your server.'],
      },
    ],
    careful: ['The SereniBase SDK refuses a secret key in a browser. Plain requests can’t check that for you.', 'A setting whose name starts with VITE_, NEXT_PUBLIC_ or REACT_APP_ ends up in your website. Never put a secret key in one.'],
    screen: 'keys',
  },
  {
    key: 'need-backend',
    title: 'Do I need my own backend?',
    stepByStep: true,
    what: 'Often not. A frontend with SereniBase is enough when every person only does things they may do themselves. You need a small server of your own when something must not be decided in the browser, because users can change what their browser sends.',
    table: {
      head: ['You want to', 'Your own backend?'],
      rows: [
        ['Show a catalogue, a blog or a price list', 'No'],
        ['Let people sign up, log in and reset their password', 'No'],
        ['Let people save and see their own notes, orders or bookings', 'No, use rules with Own'],
        ['Upload photos and documents', 'No'],
        ['Take a payment', 'Yes. The payment provider’s secret key and its confirmation belong on a server'],
        ['Calculate a price or a discount that nobody may change', 'Yes'],
        ['Set a field users may not change, such as paid or role', 'Yes'],
        ['Send your own emails or text messages', 'Yes'],
        ['Use another service that needs a secret key', 'Yes'],
        ['Run something every night', 'Yes, a scheduled job is enough'],
      ],
    },
    steps: [
      {
        title: 'How a small backend fits in',
        items: [
          'Your app keeps talking to SereniBase directly for everything that needs no backend.',
          'For a payment, your app calls your server and sends the user’s access token along.',
          'Your server asks SereniBase whose token it is, looks up the price itself and does the work.',
          'It saves the result with the secret key, with the user as **owner**, so they see it in the app. See **Connect a backend**.',
        ],
      },
      {
        title: 'Test it',
        items: [
          'Log in as a normal user and try to change the protected field with the public key. It must be refused.',
          'Send your own server a wrong price. It must ignore it and use its own.',
        ],
      },
    ],
    careful: [
      'A rule covers the whole record. Who may write an order may also write its **price** and **paid** fields. Keep such fields in a separate table that users can only read, and let your server fill it.',
      'Hiding a field on the page doesn’t protect it.',
    ],
  },
  {
    key: 'stay-signed-in',
    title: 'Login and staying signed in',
    stepByStep: true,
    what: 'After login your app gets two tokens. The **access token** goes along with every request and works for 15 minutes. The **refresh token** gets a new pair when it has expired. Users don’t notice any of this, and log in again only after 30 days.',
    table: {
      head: WHO,
      rows: [
        ['Owner', 'Decides on Login settings how long both work and how many devices one user may have'],
        ['Frontend', 'Keeps the tokens, renews them and logs out. The helper file serenibase.js does this for you'],
        ['SereniBase', 'Checks the password, makes the tokens and ends the login when you block someone'],
      ],
    },
    steps: [
      {
        title: 'The steps',
        items: [
          '**Log in:** send the email and password to /auth/login. You get both tokens.',
          '**Use:** send the access token as **Authorization: Bearer** with every request, next to the public key.',
          '**Renew:** when an answer is 401 with the code **invalid_token**, send the refresh token to /auth/refresh, save both new tokens, and repeat the request once.',
          '**Log out:** send the refresh token to /auth/logout and forget both tokens.',
        ],
      },
      {
        title: 'Test it',
        items: [
          'Set **Access token lifetime** to 1 minute on a test workspace. Your app must keep working after that minute.',
          'Reload the page. The user must still be logged in.',
          'Block the test user on App users. At the next renewal your app must show the login page.',
        ],
      },
    ],
    settings: [
      {
        title: 'When it fails',
        table: {
          head: PROBLEM,
          rows: [
            ['invalid_credentials', 'Wrong email or password. After several wrong passwords the right one is refused for a while too. Offer “Forgot password?”'],
            ['account_setup_incomplete', 'The email isn’t confirmed yet. Offer to send it again'],
            ['app_access_required', 'The user has an account but may not use this app. The owner gives access on App users'],
            ['user_disabled', 'The user is blocked. Only the owner can change that'],
            ['invalid_token', 'The access token has expired. Renew it, once'],
            ['session_revoked or token_revoked', 'The login has ended. Show the login page'],
            ['Users are logged out at random', 'A refresh token works once. Two renewals at the same time end the login, so renew only once, as the helper does'],
          ],
        },
      },
    ],
    careful: [
      'Keep the access token in memory. In **localStorage** a harmful script can find it, even days later.',
      'The helper keeps the refresh token in **sessionStorage**, so the login ends when the tab is closed and a new tab asks for it again.',
      'Users have one account for every app of the workspace, but log in to each app.',
    ],
    screen: 'login',
    needsAppLogin: true,
  },
  {
    key: 'role-examples',
    title: 'Roles and rules: four examples',
    stepByStep: true,
    what: 'Find the example that looks like your app, and copy its rules. What each choice means is explained in **Roles & rules**.',
    settings: [
      {
        title: '1. Public catalogue: everyone may look, only staff may change',
        table: {
          head: ['Role', 'Products: read', 'Products: write'],
          rows: [
            ['Anonymous', 'All', 'None'],
            ['Authenticated', 'All', 'None'],
            ['staff', 'All', 'All'],
          ],
        },
      },
      {
        title: '2. Private notes: each user sees only their own',
        table: {
          head: ['Role', 'Notes: read', 'Notes: write'],
          rows: [
            ['Anonymous', 'None', 'None'],
            ['Authenticated', 'Own', 'Own'],
          ],
        },
      },
      {
        title: '3. Shop: customers see their own orders, and can’t change what they paid',
        table: {
          head: ['Role', 'Products', 'Orders', 'Payments'],
          rows: [
            ['Anonymous', 'Read All', 'None', 'None'],
            ['Authenticated', 'Read All', 'Read Own, write Own', 'Read Own'],
            ['manager', 'Read All, write All', 'Read All, write All', 'Read All'],
            ['Your own server, with a secret key', 'Everything', 'Everything', 'Everything. It adds each payment, with the customer as owner'],
          ],
        },
      },
      {
        title: '4. Team app: everyone in the team works on the same tasks',
        table: {
          head: ['Role', 'Tasks: read', 'Tasks: write', 'Salaries'],
          rows: [
            ['Anonymous', 'None', 'None', 'None'],
            ['Authenticated', 'None', 'None', 'None'],
            ['member', 'All', 'All', 'None'],
            ['lead', 'All', 'All', 'Read All, write All'],
          ],
        },
      },
    ],
    steps: [
      {
        title: 'Set up an example',
        items: [
          'On **Roles & rules**, make the roles, for example “manager”.',
          'Choose the base and set the rules as in the table. Set **every** table, also those that stay None.',
          'On **App users**, give each person their role.',
          'For the team app, turn off **Let people sign up**, so only people you invite get in.',
        ],
      },
      {
        title: 'Test it',
        items: [
          'Use **Test as user** for each role and each table, also for Anonymous.',
          'For Own: log in to your app as two different users. Each must see only their own records.',
        ],
      },
    ],
    careful: [
      'A user with two roles may do everything that either of them allows.',
      'Records made in SereniBase itself or by your server belong to nobody. Choose an owner in the record’s menu with **Set owner**, or let your server send **owner**.',
      'In the shop, an order’s total must not be trusted when the customer writes it. That is why payments are in their own table.',
    ],
    screen: 'rules',
    needsAppLogin: true,
  },
  {
    key: 'lists',
    title: 'Lists, search and paging',
    stepByStep: true,
    what: 'Show long lists piece by piece, let people search and filter, show data of linked tables, and keep a list up to date.',
    table: {
      head: ['You want', 'Add to the address'],
      rows: [
        ['Only open orders', 'filter[Status]=Open'],
        ['Price from 100 to 500', 'filter[Price][gte]=100 and filter[Price][lte]=500'],
        ['One of several values', 'filter[Status][in]=Open,Paused'],
        ['Newest first', 'sort=-created_at'],
        ['A search box', 'search=acme'],
        ['20 at a time', 'limit=20'],
        ['The customer’s name with each order', 'expand=Customer'],
        ['Orders of customers in India', 'filter[Customer.Country]=India'],
        ['The number of results', 'count=true, on the first page only'],
        ['Only some fields', 'select=Name,Price'],
      ],
    },
    steps: [
      {
        title: 'Load more, or Next and Previous',
        items: [
          'Ask for the first page. The answer has **has_more** and **next_cursor**.',
          'For the next page, send the same request with **cursor** set to next_cursor. Don’t change the filter or the sort in between.',
          'Stop when has_more is false. Hide the button then.',
          'For **Previous**, remember the cursors of the pages the user has seen, as in the code.',
        ],
      },
      {
        title: 'Notice changes of others',
        items: [
          'SereniBase doesn’t call your app when a record changes. Ask again from time to time: every 30 seconds is enough for most lists.',
          'Ask only for what changed since the last time, with **filter[updated_at][gte]**, and use the newest updated_at you got for the next question.',
          'Stop while the page isn’t visible, and ask right away when the user comes back.',
          'Deleted records don’t show up this way. Load the whole list again now and then, or use a field such as Archived instead of deleting.',
        ],
      },
      {
        title: 'Test it',
        items: ['Set the limit to 2 and select “Load more” until the end. Every record must come once.', 'Search for something that doesn’t exist. Your page must say that there are no results.'],
      },
    ],
    settings: [
      {
        title: 'When it fails',
        table: {
          head: PROBLEM,
          rows: [
            ['bad_request about a cursor', 'The filter, search or sort changed. Start again from the first page'],
            ['bad_request: No field named …', 'Check the name. Upper and lower case count'],
            ['forbidden with expand', 'The user may not read the linked table, or only their own records of it'],
            ['query_timeout', 'Ask for fewer records or a narrower filter'],
            ['rate_limited', 'You ask too often. Search only when the user stops typing for a moment'],
          ],
        },
      },
    ],
    careful: ['There are no page numbers such as “Page 3 of 12”: they are slow on large tables, and wrong as soon as someone adds a record.', 'Filters are joined with “and”. For “or”, see **where** in API reference.', 'Formula fields aren’t in the answers yet. Calculate them in your app.'],
    screen: 'reference',
  },
  {
    key: 'go-live',
    title: 'Go live',
    stepByStep: true,
    what: 'What to check before real people use your app. Do it in this order; it takes about an hour.',
    table: {
      head: WHO,
      rows: [
        ['Owner', 'Rules, login settings, keys and the test with real emails'],
        ['Frontend', 'The live address, and no test values left in the app'],
        ['Administrator of the server', 'HTTPS, the server’s address, email and backups'],
      ],
    },
    steps: [
      {
        title: 'Keep testing and real data apart',
        items: [
          'Make a separate **base** for testing, with the same tables. It has its own address, keys and records.',
          'Let your app read the Base URL and key from its settings, so the test version and the live version use different ones.',
          'App users belong to the workspace. If test users shouldn’t be in the live app, use a separate **workspace** too.',
        ],
      },
      {
        title: 'On the server, with its administrator',
        items: [
          'The server has its own address with **https://**. Browsers block requests from an https website to an http address.',
          'The server knows its public address, so links to files work outside your network (**FILE_PUBLIC_URL**).',
          'Email works: **Services that need attention** on Overview is not there.',
          'If a proxy such as nginx is in front of the server, its address is in **TRUSTED_PROXIES**, or all visitors share one limit. It must also let through uploads of up to 40 MB.',
          'Backups are made, and somebody has tried to restore one.',
        ],
      },
      {
        title: 'In the Developer section',
        items: [
          'Test **Anonymous** with Read and Write on every table with personal data. Each answer must be **Denied**.',
          'On **Login settings › Redirects & origins**, put the live address of your callback page first, with https.',
          'Add your live website to **Allowed origins**. Every other website is then refused, also localhost.',
          'Revoke the keys you made for testing, and turn off **Base management API** and **User management API** if no server uses them.',
          'On **Documentation**, check that **Private docs** is on.',
        ],
      },
      {
        title: 'The last test, on the live address',
        items: [
          'Sign up with a real email address, confirm it, log in and out, and reset the password. Do it on a phone too.',
          'Look for **sk_live_** in your website’s files, as in **Which key do I use?**',
          'Look at **Logs & usage** on the first days. Many 403 or 429 answers mean that a rule or a limit doesn’t fit.',
        ],
      },
    ],
    careful: [
      'A visitor may make 60 requests a minute and a logged-in user 120. People in one office can share the visitors’ limit, so load a page with few requests. The administrator can change the limits.',
      'Going back to the test version of your app doesn’t bring back deleted records. Only a backup does.',
    ],
    screen: 'overview',
  },
  {
    key: 'files',
    title: 'Files',
    stepByStep: true,
    what: 'Let people upload a file, show it on a page and attach it to a record, such as a photo of a product.',
    table: {
      head: WHO,
      rows: [
        ['Owner', 'Turns on the Storage API, makes a folder and sets who may upload and download'],
        ['Frontend', 'Sends the file, and asks for a link to show it'],
        ['SereniBase', 'Checks the size, the type and for viruses, and keeps the file'],
      ],
    },
    steps: [
      {
        title: 'The steps',
        items: [
          'On **Storage API**, turn it on and add a folder, for example **photos**.',
          'Select **Folder rules** and give Authenticated **Own** for both download and upload.',
          'Your page lets the user choose a file and sends it to **/storage/photos/** followed by a name of your choice.',
          'To show it on the page, ask for a link. An image tag can’t send your key, so it can’t open the file without one.',
          'To attach it to a record, save it in an **attachment** field. The record then keeps its own copy.',
        ],
      },
      {
        title: 'Test it',
        items: [
          'Upload a photo and a file of a type you don’t allow. The second must be refused.',
          'Log in as another user and ask for the first user’s file. With Own it must be refused.',
        ],
      },
    ],
    settings: [
      {
        title: 'When it fails',
        table: {
          head: PROBLEM,
          rows: [
            ['feature_disabled', 'The Storage API is off, or uploading or deleting is'],
            ['forbidden', 'The folder rules don’t allow it'],
            ['payload_too_large', 'The file is over the largest size on Storage API'],
            ['validation_failed', 'The type isn’t allowed, or a virus was found'],
            ['The image stops showing after an hour', 'The link has expired. Save the path, not the link, and ask for a new one'],
            ['The other files of the record are gone', 'The attachment field is the whole list. Send the files it has together with the new one'],
          ],
        },
      },
    ],
    careful: [
      'Two users can choose the same file name. Put something unique in the path, as in the code, or the second upload is refused or replaces the first.',
      'Make a folder **public** only for files everyone may see, such as logos.',
    ],
    screen: 'storage',
    needsAppLogin: true,
  },
];
