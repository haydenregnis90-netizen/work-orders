# Work Order emails are sent from the staff member's own Outlook mailbox

"Send email" signs the staff member in to Microsoft 365 in the browser and sends the email, with the Work Order PDF attached, through Microsoft Graph from their own mailbox. It replaces opening a pre-filled Outlook email, which could not attach the PDF, still needed someone to press Send, and logged the Work Order as sent even when nobody did.

## Considered Options

- **Pre-filled Outlook email**: nothing to set up, but a web address can't carry an attachment or send anything. It stays as a fallback, and the Work Order is logged as sent only when staff say it was.
- **Email delivery service behind a server function**: sends without a Microsoft sign-in, but needs another account, a secret key and mail records for the domain, and sent emails wouldn't be in the mailbox's Sent Items.

## Consequences

The app needs an app registration in the company's Microsoft 365, with only the delegated `Mail.Send` permission. Its client ID goes in `config.js` and is not a secret. Until it is there, only the fallback is offered.

A Work Order is logged as sent once Outlook accepts the email. That doesn't prove it was delivered: a wrong address still bounces to the mailbox.
