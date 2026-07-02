# Sistema de Controle de Solicitações

## Overview
This project is a comprehensive request management system designed for procurement processes, featuring a 6-level sequential approval workflow (Levels 0-5) and role-based access control. The system aims to streamline purchase requests, enhance visibility, and provide financial oversight.

Key capabilities include multi-item request creation with departmental routing, a robust 5-level approval hierarchy, integrated financial management with scheduled fund releases, and role-based authentication and authorization. It also supports supplier and product management. The business vision is to provide a robust, scalable solution for organizations to manage their procurement workflows efficiently, reduce manual overhead, and gain better control over spending. The market potential lies in any organization seeking to digitize and optimize its internal purchasing request and approval processes.

## User Preferences
I prefer clear and concise explanations. When proposing changes, please outline the high-level approach first and ask for confirmation before diving into implementation. I favor an iterative development approach. Do not modify the core architectural patterns without prior discussion. Ensure all code is well-documented and follows best practices. Do not make changes to files outside the `workspace/` directory.

## System Architecture

### UI/UX Decisions
The frontend uses HTML5, Bootstrap 5, and vanilla JavaScript, providing a responsive and modern user experience. Design emphasizes clarity and ease of use, with features like customizable themes (light, dark, auto) and visual indicators for approval statuses and workflow levels.

### Technical Implementations
- **Backend**: FastAPI for high performance and asynchronous operations, with SQLAlchemy as the ORM.
- **Frontend**: Jinja2 for HTML templating, Bootstrap 5 for responsive design, and vanilla JavaScript for dynamic client-side logic.
- **Database**: PostgreSQL (external) is required. Connection pooling is enabled. SQLite is no longer supported.
- **Authentication**: JWT with bcrypt for secure password hashing and token-based authentication (8-hour expiration).
- **Authorization**: Role-based access control (RBAC) with 7 predefined roles and granular permissions being introduced for fine-grained control over viewing, managing, editing, and monetary values.

### Feature Specifications
- **Authentication & Authorization**: JWT-based login, bcrypt password hashing, 7 distinct roles with customizable and granular permissions, 8-hour token expiration, and role-protected routes.
- **Request Management**: Create multi-item requests, select target department, assign categories, priorities, mandatory justification, expected delivery date, and observations. Includes item details like name, description, quantity, unit price, and suggested supplier.
- **6-Level Sequential Approval Workflow (Levels 0-5)**:
    - **Level 0 (Requester)**: Initial request creation.
    - **Level 1 (Department)**: Initial departmental validation (Technology, Manager roles) without viewing monetary values.
    - **Level 2 (Selection)**: Verification of item suitability (Selection role).
    - **Level 3 (Procurement)**: Addition of quotes and values (Procurement role), including payment type selection.
    - **Level 4 (Management)**: Managerial approval (Managerial role), with comprehensive purchase analysis modal.
    - **Level 5 (Finance)**: Final financial approval and scheduling (Finance, Admin roles), requiring mandatory scheduling of fund release and payment confirmation with document attachments.
- **Business Rules**: Requests initiate at Level 0, advance only upon approval, approvers only see requests at their level, no duplicate approvals, rejection at any level cancels the request. Level 1 approvers do not see values; Level 3 introduces them. Level 5 requires financial scheduling. "Request More Info" workflow supported.
- **Financial Management**: Scheduled fund releases (date, value, observations), financial dashboard, payment confirmation and document attachment.
- **Dashboards**: Tailored views for Requesters and Approvers, with operational metrics like by-level counts, SLA alerts, and unread notifications.
- **Departmental Control**: Defined departments with budget limits, request filtering, and responsibilities.
- **Supplier Management**: CRUD operations for suppliers.
- **Product/Items Management**: CRUD operations for products and services, including product dropdown in quotation form.
- **Document Management**: Attach payment documents at Level 5, with view/download functionality.
- **Destinations**: CRUD for destinations, linkage to solicitations, and filtering.
- **Print/PDF Functionality**: Generate printable solicitation documents.
- **Comprehensive Notification System**: Ensures all stakeholders (requester, approvers, department managers, commenters, task assignees, admins) are notified about solicitation events.
- **Advanced Features**: Dynamic approval rules with multi-approver thresholds, quotation templates, SLA monitoring with alerts, and a Task Pool system for work distribution.

### System Design Choices
The system is modular, separating backend API logic from frontend presentation. It follows RESTful principles. Database models use SQLAlchemy. Authentication is stateless via JWTs. The approval flow is strictly sequential and enforced by RBAC and granular permissions.

## External Dependencies
- **FastAPI**: Python web framework.
- **SQLAlchemy**: Python SQL toolkit and Object Relational Mapper.
- **Uvicorn**: ASGI server.
- **Python-Jose**: For JWT handling.
- **Bcrypt**: For password hashing.
- **Jinja2**: Templating engine.
- **Bootstrap 5**: CSS framework.
- **Font Awesome 6**: Icon library.