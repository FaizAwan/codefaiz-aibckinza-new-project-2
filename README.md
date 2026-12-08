# AL SHIFA HOSPITAL: Hospital Management System

A hospital management website with OPD, admissions and beds, lab tests, pharmacy, final billing, and a secure dashboard for each hospital. It is built with plain HTML, CSS, JavaScript, PHP and MySQL/MariaDB.

> **Important:** Do not double-click the HTML files. The pages call the PHP API and use login sessions, so the project must be opened through a local web server at `http://localhost`.

---

## 1. Requirements

You need:

- **PHP 8.1 or newer**, with the **PDO MySQL** extension enabled.
- **MySQL 8** or **MariaDB 10.5** or newer.

Easy options for beginners:

| Your computer | Easiest option | Notes |
|---|---|---|
| Windows | [XAMPP](https://www.apachefriends.org) or [Laragon](https://laragon.org) | Includes PHP and MySQL in one install. |
| macOS | [MAMP](https://www.mamp.info) | Includes PHP and MySQL. |
| Any OS | Built-in PHP server + MySQL or MariaDB | Use this if you already have PHP and MySQL installed. |

Check your PHP version and PDO MySQL support:

```bash
php -v
php -m | grep -i pdo_mysql
```

On Windows (without grep), run `php -m` and look for `pdo_mysql` in the list.

---

## 2. Set up the database

Run these steps in order. The order matters because `schema.sql` creates the tables and `seed.sql` fills them with starting data.

1. Start MySQL or MariaDB (in XAMPP, start the **MySQL** module).
2. Create an empty database called `hms_saas`. You can do this in phpMyAdmin (`http://localhost/phpmyadmin`) or from the command line:

   ```sql
   CREATE DATABASE hms_saas CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

3. Import `database/schema.sql` into `hms_saas`.
4. Import `database/seed.sql` into `hms_saas`.
5. Import `database/service_inquiries.sql` into `hms_saas`.

From the command line, the same steps look like this (replace `root` with your MySQL user):

```bash
mysql -u root -p hms_saas < database/schema.sql
mysql -u root -p hms_saas < database/seed.sql
mysql -u root -p hms_saas < database/service_inquiries.sql
```

---

## 3. Configure the project

1. In the `config` folder, copy `.env.example` and rename the copy to `.env`.
2. Open `config/.env` and set these values:

   ```
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=hms_saas
   DB_USER=root
   DB_PASS=your_mysql_password
   ```

   - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASS` are the exact names the project reads (see `config/db.php`).
   - In XAMPP the default user is `root` with an empty password. Leave `DB_PASS=` empty in that case.
   - Never share or upload `config/.env` to the internet.

---

## 4. Run the project

1. Open a terminal in the **project root** (the folder that contains `index.html` and `api/`).
2. Start the PHP server:

   ```bash
   php -S localhost:8000
   ```

3. Open your browser at:

   ```
   http://localhost:8000/index.html
   ```

If you use XAMPP, you can instead place the project in `htdocs` and open `http://localhost/your-project-folder/index.html`.

To stop the server, press `Ctrl + C` in the terminal.

---

## 5. Pages to visit

| Page | URL (after `http://localhost:8000/`) | Needs login? |
|---|---|---|
| Home | `index.html` | No |
| About | `about.html` | No |
| Features | `features.html` | No |
| Services | `services.html` | No |
| Service details | `service-detail.html?service=opd-management` | No |
| Module details | `module-detail.html?module=opd` | No |
| Contact | `contact.html` | No |
| Sign up | `signup.html` | No |
| Login | `login.html` | No |
| Dashboard | `app/dashboard.html` | Yes |

The dashboard opens only after you log in. If you open it first, you are sent to the login page and returned to the dashboard after signing in.

---

## 6. Accounts

- **Hospital accounts:** open `signup.html`, enter your hospital name, your name, an email and a password of at least 8 characters. A 30-day trial starts automatically, and you are signed in after sign-up.
- **Platform owner (super admin):** `seed.sql` creates an account with the email `admin@hms.local`. The password hash in the seed file is a placeholder, so this login may not work until you set a real password. To set one, generate a hash in PHP and update the row in `super_admins`:

  ```bash
  php -r "echo password_hash('ChooseAStrongPassword', PASSWORD_DEFAULT), PHP_EOL;"
  ```

  Then run `UPDATE super_admins SET password_hash='PASTE_HASH_HERE' WHERE email='admin@hms.local';` in phpMyAdmin.

---

## 7. Troubleshooting

**Blank page or "file not found"**
- Make sure the terminal is in the project root when you run `php -S`.
- Use `http://localhost:8000/...`, not a `file:///` address.
- Check the file name in the URL. File names are case sensitive on Linux and macOS.

**"The server is not running" message on a page**
- The page cannot reach the PHP API. Start `php -S localhost:8000` (or start Apache in XAMPP) and refresh the page.

**Database connection error or "Service unavailable"**
- Make sure MySQL or MariaDB is running.
- Check the values in `config/.env` against your MySQL user, password and database name.
- Confirm `hms_saas` exists and that you imported `schema.sql`.

**Login or dashboard does not work**
- Confirm you imported `seed.sql` and `service_inquiries.sql` after `schema.sql`.
- Allow cookies in your browser for `localhost`.
- Log out, close the tab and sign in again.
- If you use the platform owner account, follow the password step in Section 6.

**Missing PHP extension (`could not find driver`)**
- Enable `pdo_mysql` in `php.ini` (uncomment `extension=pdo_mysql`), then restart the server.

**Port already in use**
- Use another port, for example `php -S localhost:8080`, and open `http://localhost:8080/index.html`.

**Changes do not appear**
- Hard refresh the page: `Ctrl + F5` on Windows or `Cmd + Shift + R` on macOS.
- Make sure you saved the file and restarted the PHP server after editing `.env`.

---

## 8. Project structure

```
index.html … contact.html   Public pages
module-detail.html          Hospital module pages
service-detail.html         Service pages
login.html / signup.html    Account pages
app/dashboard.html          Protected dashboard (login required)
api/                        PHP endpoints (JSON)
assets/css/style.css        Styles
assets/js/                  Page scripts
config/                     Configuration (.env is private)
database/                   SQL schema and seed files
```