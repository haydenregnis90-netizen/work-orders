# Work Orders

An HVAC services company issues work orders that send outside companies to attend client sites and carry out work on its behalf.

## Parties and places

**Subcontractor**:
An outside company that receives a Work Order and carries out the work on the company's behalf.
_Avoid_: Contractor, recipient, supplier

**Technician**:
An individual person who attends a Site for a Subcontractor.
_Avoid_: Tech, worker

**Client**:
The party the work is ultimately done for, and who the company invoices; owns one or more Sites.
_Avoid_: Customer

**Site**:
A physical location where work is carried out, with its own address and on-site contact.
_Avoid_: Location, property

**Project Manager**:
The company staff member responsible for a Work Order, who deals with its Subcontractor and approves its Variations.
_Avoid_: PM (in prose), coordinator

**Site Access Details**:
What a Technician needs to get into and work safely at a Site, such as keys or codes, parking, hours, induction and known hazards.
_Avoid_: Site notes, site info

**Equipment**:
A unit at a Site that a Work Order concerns, described by make, model and where it is in the building.
_Avoid_: Asset, unit, system

## Work orders

**Job**:
A Client's request for work at a Site, which may need several Work Orders, for example a quote, then the repair, then a follow-up.
_Avoid_: Request, ticket

**Work Order**:
A numbered instruction to a Subcontractor to attend a Site and carry out described work, under the company's terms and conditions.
_Avoid_: WO (in prose), job, ticket

**Reported Fault**:
The problem as the Client described it, before anyone has attended.
_Avoid_: Description, issue, complaint

**Scope of Work**:
What the company wants the Subcontractor to do on a Work Order, which may differ from the Reported Fault.
_Avoid_: Description, job description

**Exclusion**:
Work that a Work Order explicitly does not cover.
_Avoid_: Out of scope

**Attend By**:
The date and time by which the Subcontractor must arrive at the Site, set from the Work Order's Priority unless the Project Manager changes it.
_Avoid_: Deadline, ETA, SLA

**Work Order Number**:
The number that identifies exactly one Work Order and is never reused, even after it is Cancelled.
_Avoid_: WO number, reference

**Work Order Value**:
The maximum amount, excluding GST, that the company authorises a Subcontractor to charge for a Work Order.
_Avoid_: Price, quote, total

**Variation**:
A written approval of a Subcontractor Quote that raises the Value of an existing Work Order.
_Avoid_: Extra, overrun

**Call Type**:
The kind of work a Work Order asks for, such as a business-hours callout or scheduled preventative maintenance.
_Avoid_: Job type, category

**Priority**:
How quickly the Subcontractor must respond to a Work Order: Normal, Urgent or Emergency.
_Avoid_: Urgency, severity

**Deliverable**:
Something a Subcontractor must hand over for a Work Order, such as before-and-after photos, a job report, recommendations or a Subcontractor Quote for additional work.
_Avoid_: Requirement, standard requirement

**Terms and Conditions**:
The company's rules a Subcontractor accepts by attending a Site, fixed onto each Work Order as they stood on the day it was Issued.
_Avoid_: T&Cs (in prose), payment terms

## Quotes and invoices

**Subcontractor Quote**:
A Subcontractor's price for work, given in answer to a Quote Request Work Order or for additional work found on site.
_Avoid_: Quote (unqualified)

**Client Quote**:
The company's price for work, given to a Client.
_Avoid_: Quote (unqualified)

**Subcontractor Invoice**:
A Subcontractor's request for payment from the company, which must quote the Work Order Number.
_Avoid_: Invoice (unqualified), bill

**Client Invoice**:
The company's request for payment from a Client.
_Avoid_: Invoice (unqualified), bill

## Work order life cycle

**Issued**:
A Work Order that has been sent to its Subcontractor.

**Attended**:
A Work Order whose Subcontractor has been to the Site, but has not yet supplied the evidence of completion.

**Completed**:
A Work Order whose Subcontractor has supplied photos, a job report and a Subcontractor Invoice quoting the Work Order Number.
_Avoid_: Done, finished (for a Work Order that has only been attended)

**Cancelled**:
A Work Order that has been withdrawn and will not be paid.
