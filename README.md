# Business Command Center

Build a web application called "AI Business Command Center".



This is a prototype for an AI receptionist and missed-lead recovery system for small home-service businesses.



For the first prototype, use a fictional HVAC company called "Demo Air HVAC".



The application will eventually allow a business owner to:



1. Configure their business information.

2. Define their service area.

3. Define services they provide.

4. Define approved pricing information.

5. Define business hours.

6. Define emergency situations.

7. View incoming leads.

8. View conversations between customers and the AI receptionist.

9. View appointments.

10. View situations that require human intervention.



For this first build, DO NOT add real phone calls, SMS, payments, voice AI, or external CRM integrations.



Create a professional, simple responsive web application that works well on both phone and desktop.



Create these initial pages:



- Dashboard

- Leads

- Conversations

- Appointments

- Escalations

- Settings



Use fictional demonstration data only.



The Dashboard should show:



- New Leads

- Qualified Leads

- Booked Appointments

- Human Escalations

- Estimated Recovered Revenue



The Leads page should show a table of fictional leads with:



- Customer name

- Phone

- Service requested

- ZIP code

- Urgency

- Status

- Estimated value



The application should be designed so that we can add a database, authentication, rules engine, AI conversation simulator, appointment booking, follow-ups, and automated notifications in later steps.



Do not build those advanced systems yet.



First create the clean application foundation and navigation.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://demo-air-pilot.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/8ed6a375-bec2-5694-b1b6-1d6310e833d9).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
