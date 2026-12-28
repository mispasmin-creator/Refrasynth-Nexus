
## **📝 Refrasynth Nexus: FMS Management System**

<div align="center">


<p align="justify">Refrasynth Nexus is an internal enterprise workflow management platform designed to centralize manufacturing, sales, procurement, inventory, logistics, and operational reporting. The application brings together Order to Collection (O2C), Purchase FMS, dispatch management, inventory tracking, MIS reporting, Turnaround Time (TAT) monitoring, and user administration in a Nexus interface. React and Vite provide the application frontend, while Supabase and PostgreSQL support persistent business records and data access. Stage-wise Planned and Actual dates enable teams to monitor pending work, completed activities, delays, and operational accountability.</p>

![Refrasynth Nexus](./svg/refrasynth-nexus.svg)


[![React](https://img.shields.io/badge/React-Frontend-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![JavaScript](https://img.shields.io/badge/JavaScript-Application-F7DF1E?logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-UI-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

</div>

## **✨ Features**

- **Nexus dashboard:** Monitor recent orders, pending work, dispatch status, and operational KPIs.
- **Workflow management:** Track stage-wise Planned dates, Actual dates, delays, and completion status.
- **Order management:** Manage PO entry, customer information, product specifications, and order records.
- **Purchase management:** Track procurement, approvals, lifting, payment, and audit activities.
- **Dispatch and logistics:** Coordinate delivery planning, logistics approvals, loading, weighment, invoicing, and material receipt.
- **Inventory management:** View inventory records with compact tables, search, filters, and pagination.
- **MIS and TAT:** Review stage-wise performance, owner-wise work, pending activities, and historical records.
- **User administration:** Manage users, roles, credentials, and module-level access.
- **Operational reporting:** Search, filter, refresh, and export records where supported by the module.
- **Reporting integration:** Google Sheets and Apps Script can support operational data reporting from Supabase.

### **🧰 Architecture Layers**

```text
Frontend        - React.js, JavaScript & Vite       - UI, workflow management & build tooling
Styling         - Tailwind CSS & CSS                - Dashboard & component styling
Backend         - Express.js & Vercel               - Workspace APIs & business operations
Database        - Supabase & PostgreSQL             - Persistent business records
Authentication  - Unified Login                     - User access & session management
Storage         - Supabase Storage                  - File management
Reporting       - Google Apps Script & Sheets       - Operational reporting
```

## **🏛️ System Architecture**
![Refrasynth Nexus](./svg/refrasynth-architecture.svg)

<p align="justify">The React frontend connects to workspace APIs hosted on Vercel. The Express.js backend handles authentication, access control, and business operations across the Orders, Store, and Purchase Supabase databases. Supabase also provides shared session storage and file storage. Google Apps Script and Google Sheets support reporting integrations where configured.</p>











