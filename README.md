# Email Automation Pro

A beautiful, modern web application for automating dynamic email campaigns powered by your Excel or CSV datasets. 
Repository: [srivathsangms/Mail-automation-with-custom-mail-id](https://github.com/srivathsangms/Mail-automation-with-custom-mail-id)

## Features

- **Single Send:** Quickly send an email to a single recipient.
- **Batch Send:** Upload an Excel (`.xlsx`, `.xls`) or CSV file and map your data natively to bulk emails.
- **Dynamic Tags:** Use `<Tag>` syntax to insert personalized recipient data (e.g., `<NAME>`, `<ID>`) into both the **Subject** and the **Message Content**.
- **Live Preview:** See exactly what your email subject and body will look like with placeholders replaced by actual data.
- **Custom Sender Credentials:** Configure your sender email and 16-digit App Password on the fly directly inside the application's UI.

## Local Setup

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v16.x or later)

### 2. Install Dependencies
Clone this repository and run the install command inside the directory:
```bash
npm install
```

### 3. Environment Context (Optional)
If you prefer not to enter your sender credentials into the frontend settings modal every time, you can create a `.env` file in the root based on the following:
```
EMAIL_USER=your_gmail_address@gmail.com
EMAIL_PASS=your_16_digit_app_password
```

**How to trigger Google App Passwords:**
To generate the 16-digit App Password, make sure you have 2-Step Verification enabled on your Google Account and visit: [Google App Passwords](https://myaccount.google.com/apppasswords)

### 4. Run the Servers

**Backend API:**
In a separate terminal, start the Node.js/Express server. This will listen for POST requests to send emails using Nodemailer.
```bash
npm run dev:server
```

**Frontend React Client:**
Start the development preview build using Vite:
```bash
npm run dev
```

Open `http://localhost:5173` (or whichever port Vite provides) to start sending out your email campaigns!
