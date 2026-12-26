# Deploy FirstStore on Azure, AWS, or Google Cloud

FirstStore Mode A runs Next.js, Express, Socket.IO, and the rider dispatch scheduler in one Node.js process. One Linux VM serves all five portals over HTTPS. MongoDB stays on Atlas. Private uploads live on the VM's persistent disk at `apps/api/private-uploads` relative to the checkout.

## Choose a provider

| Provider | Service | Student or free option | What to check before creating the VM |
| --- | --- | --- | --- |
| Microsoft Azure | Azure Virtual Machines | Azure for Students offers eligible students $100 in credit for 12 months without requiring a credit card. Eligible new customers also get monthly VM hour allowances on select sizes for 12 months. | Verify the subscription, region, VM size, managed disk, and public IP price. Check Central India and `Standard_B2ats_v2` first. |
| Amazon Web Services | Amazon EC2 | The standard AWS Free account plan for eligible new accounts starts with $100 in credits, with up to $100 more available through activities. It lasts up to six months or until credits run out. School-provided accounts can have their own limits. | Check EC2 access, instance price, EBS disk, public IPv4, and credit expiry. Ask the institution whether a lab account can run a persistent public service. |
| Google Cloud | Compute Engine | Eligible new customers can get a $300 trial for up to 90 days. The Compute Engine Free Tier includes eligible monthly usage of a non-preemptible `e2-micro` in certain US regions. | Use `us-west1`, `us-central1`, or `us-east1` for the eligible VM. Check disk type, public IPv4, and outbound traffic charges. Mumbai can reduce latency for users in India, with standard pricing or available credits. |

Azure is a reasonable starting point if your student subscription shows an eligible VM in a nearby region. Aim for at least 2 GB of RAM if you will build Next.js on the server. An `e2-micro` may be suitable for a small demo. If the build runs out of memory on a small VM, use a larger build machine with the same Linux architecture or resize the VM after checking the price.

Check the projected cost, credit expiry, and budget alerts in the provider's billing console. Budget alerts notify you when a threshold is reached. Resource charges depend on the plan, and disks or reserved IPs can continue to incur costs after compute stops.

[Azure for Students](https://azure.microsoft.com/en-us/free/students/) · [AWS Free Tier plans](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html) · [Google Cloud Free Program](https://docs.cloud.google.com/free/docs/free-cloud-features) · [Google Cloud IP pricing](https://cloud.google.com/vpc/network-pricing)

## Claim credits before creating a VM

Have access to your college-issued inbox and know which cloud account will own the deployment. The three providers use student email differently.

| Provider | What your student email unlocks | What you should see before deploying |
| --- | --- | --- |
| Azure | Direct academic verification for the Azure for Students offer | An active **Azure for Students** subscription and a credit balance in **Education Hub** |
| AWS | Access to learning programs or invitations from your college. The general AWS Free Plan has its own signup and eligibility rules. | An active **Free Plan** or an approved college account with terms that allow your deployment |
| Google Cloud | Academic verification after your faculty distributes a course invitation. The standard Google Cloud trial has a separate signup. | A course billing account with redeemed credits, or an active **Free Trial** billing account linked to the project |

### Azure for Students

1. Check eligibility. Microsoft requires you to be at least 18 and enrolled full-time at an accredited degree-granting two- or four-year institution. Use the email address issued by that institution. Microsoft limits the offer to one subscription per eligible person.
2. Open the [Azure for Students offer](https://azure.microsoft.com/en-us/free/students/) and select **Start free** or **Apply now** for **Azure for Students**. This offer includes the credit for eligible applicants. The similarly named **Azure for Students Starter** has a different set of benefits.
3. Sign in with the Microsoft account you intend to use for Azure. When asked to verify academic status, enter your college email address. Open the verification message in that inbox and follow the link or enter the code shown in the signup flow.
4. Complete the contact and country information and accept the offer terms. Azure for Students does not require a credit card at signup. If the flow asks for a card, confirm that the selected offer is **Azure for Students** before proceeding.
5. Open [Azure Portal](https://portal.azure.com/) and search for **Subscriptions**. Open **Azure for Students** and confirm its status is active. If the subscription is missing, check the signed-in account and the selected directory.
6. Search the portal for **Education Hub**. On **Overview**, check the credit balance, usage and renewal date. When creating the VM, select that same subscription in the **Subscription** field. Renew through Microsoft's student offer when prompted if you remain eligible.

If your academic email is rejected, check that your institution issued it and that you can receive external email. If it still fails, use the offer's support links or ask your college IT office which academic account Microsoft can verify. If you already use [GitHub Education](https://education.github.com/pack), the Microsoft Azure offer listed there links to the student signup. Check the Azure portal for the resulting subscription and balance.

[Azure offer and eligibility terms](https://azure.microsoft.com/en-us/pricing/offers/ms-azr-0170p/) · [Check credit in Education Hub](https://learn.microsoft.com/en-us/azure/education-hub/navigate-costs)

### AWS Free Plan and college programs

**For a personal EC2 deployment**, use the regular Free Plan signup if you are eligible.

1. Open [AWS Free Tier](https://aws.amazon.com/free/) and choose to create an AWS account. You can use your college email if you expect to keep access to it. The email is used for account verification and recovery. Eligibility for the signup credits comes from the AWS offer.
2. Enter the account email and name, verify the code AWS sends, and set the root account password. AWS also asks for contact information and payment or identity verification during account setup. Select your actual country and follow the screens for that country.
3. Select **Free Plan** when the account plan options are displayed. Review the plan before confirming. Wait for the AWS activation email, then sign in and enable multifactor authentication for the root account.
4. In **Billing and Cost Management**, open **Credits**. Confirm the signup credit, remaining amount, expiry date, and eligible services. The current offer grants eligible new accounts $100 at signup, with up to $100 more available through qualifying activities. Use the **Explore AWS** widget if your account offers those activities.
5. Open **EC2** and confirm the target region and instance are available under your plan. Estimate EC2, EBS, and public IPv4 usage against your credit balance. Set a reminder before the Free Plan or credit ends. Decide whether to migrate or switch plans before the app depends on that endpoint.

**If your college provides AWS Academy**, ask the course instructor for an invitation to the **Learner Lab** or details of any separate deployment credit the college offers. Accept the invitation through your school inbox, sign in to the course portal, open **Learner Lab**, start the lab, and launch the AWS Console from the lab page. Check the lab's remaining budget, session length, approved regions, allowed services, and whether public endpoints remain available between sessions. Follow the course terms before putting a shared app on that account.

If your college gives you a separate eligible AWS promotional code, go to **Billing and Cost Management → Credits → Redeem credit**, enter it, and check that the applied credit covers your planned services. **AWS Educate** also offers free practice labs with email signup. Use those labs to learn EC2 and networking. Their resources are governed by lab access and session limits.

[AWS account signup](https://docs.aws.amazon.com/accounts/latest/reference/getting-started.html) · [AWS Free Tier credits](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier.html) · [AWS promotional credits](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/credits.html) · [AWS Academy](https://aws.amazon.com/training/awsacademy/) · [AWS Educate](https://aws.amazon.com/education/awseducate/)

### Google Cloud education credits and Free Trial

**If FirstStore qualifies as coursework**, ask your instructor whether the course has a Google Cloud education grant.

1. Your instructor applies through Google's faculty program if the course lacks a grant. Once approved, the instructor distributes a student verification link. The grant amount depends on the course.
2. Open the faculty link and confirm your school email. Wait for Google's coupon email after your student verification succeeds.
3. Open the coupon email and select **Redeem now**. Sign in to the Google Account you will use for the project. Check that the coupon field is populated, or paste the code from the email. Read the terms and select **Accept and continue**.
4. In **Google Cloud Console → Billing**, locate the new billing account named for your course. Check its credit balance and expiry. Create a project for FirstStore or open the intended project and use **Billing** to link it to that account, subject to school permissions.
5. Confirm Compute Engine is permitted for the project and that the education grant covers your use. If you cannot see or select the course billing account, verify which Google Account redeemed the coupon and ask your instructor about access before provisioning resources.

**If you have no course grant**, use the general trial if you qualify.

1. Open [Google Cloud Free Program](https://docs.cloud.google.com/free/docs/free-cloud-features) and select **Start free**. Sign in to your Google Account, choose your country, and complete the identity and payment-method verification. A school address can be used where your institution permits it. The trial is based on Google's new-customer criteria.
2. After signup, open **Billing** and confirm the account is marked **Free Trial** with the promotional balance and trial expiry. Link your FirstStore project to that billing account before enabling Compute Engine.
3. The standard trial offers eligible new customers $300 for up to 90 days. Trial resources stop when the credit or time runs out unless you upgrade. If you upgrade to keep using the Compute Engine Free Tier, check the ongoing eligibility of VM hours and disk usage separately from public IPv4 and network charges.

[Google education credit instructions](https://docs.cloud.google.com/billing/docs/how-to/edu-grants) · [Google Cloud trial eligibility and billing](https://docs.cloud.google.com/free/docs/free-cloud-features) · [Manage a project's billing account](https://docs.cloud.google.com/billing/docs/how-to/modify-project)

### Confirm the account before provisioning

Record the selected account or subscription, credit balance and expiry date, VM region and size, disk type, and estimated public IP cost. Set a billing alert if your plan supports it. After deploying, check the billing dashboard again once usage appears to confirm that the expected credits or allowances cover the resources you chose.

## 1. Create one Ubuntu VM

Use Ubuntu 24.04 LTS x86-64 and SSH key authentication. Allow inbound TCP **80** and **443** for the web and **22** from your own public IP only. Keep Node's port **3000** closed at the cloud firewall. Use a stable public IP if you will point DNS and Atlas at it, and check the cost before reserving one.

### Azure Virtual Machines

1. Open **Azure Portal → Subscriptions** and verify **Azure for Students** is selected.
2. Open **Virtual machines → Create → Azure virtual machine**. Create a resource group such as `firststore` and select your region, Ubuntu image, and VM size. Review the portal's estimate.
3. Set the administrator username, such as `azureuser`, and choose **SSH public key**. Save the private key securely if Azure generates the pair.
4. In **Disks**, select managed storage and review its cost. In **Networking**, configure the public IP and network security group using the ports above.
5. Review and create the VM. Find the public IP on **Overview** and connect with `ssh -i ~/.ssh/firststore-azure azureuser@PUBLIC_IP`, substituting your key path.

[Azure Linux VM quickstart](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/quick-create-portal)

### Amazon EC2

1. Open **AWS Billing and Cost Management** and check the account plan and remaining credits. Open **EC2 → Instances → Launch instances** in the intended region, such as Mumbai (`ap-south-1`).
2. Select the Ubuntu 24.04 x86-64 AMI and an available instance type that fits the budget. Create or select an SSH key pair.
3. Select a public subnet with internet access. Configure the security group using the ports above. Use persistent EBS storage and review the root volume's **Delete on termination** setting before storing uploads on it.
4. Launch the instance. For stable DNS and Atlas access, associate an Elastic IP if its price fits the budget. Connect with `ssh -i ~/.ssh/firststore-aws.pem ubuntu@PUBLIC_IP`.

[EC2 Linux quickstart](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/EC2_GetStarted.html) · [AWS public IPv4 pricing](https://aws.amazon.com/vpc/pricing/)

### Google Compute Engine

1. Create or select a project in **Google Cloud Console**. Link the intended billing account and review its credits.
2. Open **Compute Engine → VM instances → Create instance**. For the Free Tier, choose an eligible US region, the `e2-micro` type, and a **standard persistent disk** within the published 30 GB-month allowance. Select Ubuntu 24.04 x86-64.
3. Configure the external IP and VPC firewall for the ports above. Scope web rules to this VM using a network tag or another appropriate target. If using browser SSH with Identity-Aware Proxy, follow Google's SSH access instructions for IAP.
4. Create the VM and connect through **SSH** in the console or with the SSH username and key you configured.

[Create a Linux VM](https://cloud.google.com/compute/docs/create-linux-vm) · [Compute Engine SSH](https://cloud.google.com/compute/docs/connect/standard-ssh)

## 2. Set up the application on the VM

Use the same steps on any of the three providers. These examples use `store.example.com`. Replace it with your actual hostname and create an A record pointing to the VM's public IPv4 address.

1. Install Git and Node.js 24 LTS, version 24.12 or later. If using the official Node.js instructions with nvm, run `nvm install 24` as the user who will run FirstStore. Install Caddy with its Ubuntu package. [Node.js installation](https://nodejs.org/en/download) · [Caddy packages](https://caddyserver.com/docs/install)
2. In MongoDB Atlas, add the VM's outbound public IP to the project IP access list. Use the existing database connection string if this VM is taking over the live app. Use a separate test database to validate deployment while Render is still running its dispatch scheduler. [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
3. From the VM, clone the repository when the approved Mode A application revision is available on GitHub. Use your authorized repository credentials if it is private. A commit containing only this guide does not deploy the Mode A application.

   ```bash
   cd "$HOME"
   git clone https://github.com/sarveshbaghel/firststore.git
   cd firststore
   cp .env.example .env
   chmod 600 .env
   nano .env
   ```

4. In the repository's `.env`, set the public origin and backend settings before building.

   ```dotenv
   NODE_ENV=production
   PORT=3000
   UNIFIED_WEB=true
   ALLOW_DEV_OTP=false
   APP_ORIGIN=https://store.example.com
   NEXT_PUBLIC_APP_ORIGIN=https://store.example.com
   MONGODB_URI=<existing Atlas connection string>
   JWT_ACCESS_SECRET=<private value of at least 32 characters>
   JWT_REFRESH_SECRET=<different private value of at least 32 characters>
   ```

   Preserve `DATA_ENCRYPTION_KEY` when migrating an existing database. If the old app had no explicit key, it used the old JWT access secret for encryption. Put that original value in `DATA_ENCRYPTION_KEY` before rotating the JWT secret. Copy the existing Firebase, Razorpay, and GA4 configuration from the deployed services where applicable. Leave `NEXT_PUBLIC_API_ORIGIN`, `NEXT_PUBLIC_SOCKET_URL`, and `SPLIT_API_ORIGIN` unset for same-origin requests.

5. Build from the repository root. During a migration, restore any existing private uploads into `apps/api/private-uploads` before serving their links. Back up that directory and keep it across updates. [Repository environment template](../.env.example)

   ```bash
   npm ci --include=dev
   npm run build
   mkdir -p apps/api/private-uploads
   command -v node
   ```

## 3. Run FirstStore after reboot and enable HTTPS

Create `/etc/systemd/system/firststore.service` with `sudoedit`. Replace `DEPLOY_USER` with your Linux username and `/ABSOLUTE/PATH/TO/node` with the result of `command -v node`. Update the checkout paths if you cloned elsewhere. If you change the version installed via nvm later, update the Node path in this unit.

```ini
[Unit]
Description=FirstStore
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=DEPLOY_USER
WorkingDirectory=/home/DEPLOY_USER/firststore
EnvironmentFile=/home/DEPLOY_USER/firststore/.env
Environment=NODE_ENV=production
ExecStart=/ABSOLUTE/PATH/TO/node /home/DEPLOY_USER/firststore/scripts/dev.mjs --production
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Keep `NODE_ENV=production` in `.env` as well. Start the service and check readiness before enabling public traffic.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now firststore
curl --fail http://127.0.0.1:3000/ready
sudo journalctl -u firststore -n 80 --no-pager
```

Set `/etc/caddy/Caddyfile` to the following, with your actual hostname. Caddy handles TLS and WebSocket upgrades. Certificate issuance requires working DNS and public access to the relevant HTTP or HTTPS ports. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) · [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

```caddyfile
store.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl --fail https://store.example.com/ready
```

## 4. Verify and cut over from Render

1. Open `/`, `/shop`, `/partner/login`, `/rider/login`, and `/admin/login` on the new host. Check `/health` and `/ready`.
2. Add the new hostname to Firebase Authentication's authorized domains. Verify sign-in, geolocation, and Socket.IO on the new HTTPS origin. Test a COD checkout through packing, the live rider offer, and delivery using test accounts.
3. Back up the live database and migrate private uploads. At cutover, stop the previous dispatch process before starting the new instance against the production database. One scheduler should own the production dispatch timers.
4. Update Razorpay's webhook URL to `https://store.example.com/v1/webhooks/razorpay` if payments are enabled. If Android uses a different hostname, rebuild both APKs with `-PfirstStoreOrigin=https://store.example.com`. See [Android setup](mobile.md).
5. Keep the prior Render deployment and storage available during validation. If you roll back, stop the new scheduler before restarting the previous one and restore the former DNS and webhook routing as needed.

For later releases, back up uploads, check out the approved revision, run `npm ci --include=dev` and `npm run build`, restart FirstStore with `sudo systemctl restart firststore`, and check `/ready`. If the build fails, diagnose it before restarting. For startup failures, check `journalctl -u firststore`, Atlas access, required environment variables, and the Node path in the unit.
