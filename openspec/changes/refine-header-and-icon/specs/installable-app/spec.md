## MODIFIED Requirements

### Requirement: Installable application
The application SHALL declare itself installable, with the name "Priority Calendar", standalone display, theme and background colors matching the interface, and icons depicting a red crosshair on a calendar in the sizes required by browsers and mobile platforms, including a maskable icon. The icon shown in browser tabs SHALL be a simplified version whose artwork fills its square so it stays recognizable at very small sizes.

#### Scenario: Install from a supporting browser
- **WHEN** a person visits the application in a browser that supports installing web apps
- **THEN** the browser offers to install it, and the installed app opens in its own window showing the same interface

#### Scenario: Browser tab icon
- **WHEN** the application is open in a browser tab
- **THEN** the tab shows a calendar-and-crosshair icon whose artwork fills the icon area rather than sitting inside a wide empty margin

#### Scenario: Installed icons unchanged
- **WHEN** the application is installed or added to a home screen
- **THEN** the installed icon, including its maskable variant, keeps its existing artwork and safe margin
