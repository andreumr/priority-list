# installable-app Specification

## Purpose

Lets the application be installed on a device and opened without a network connection, so a planner used from a phone or laptop behaves like a native app while remaining a plain web app.

## Requirements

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

### Requirement: Offline launch
After the application has been loaded online once, it SHALL open and be fully usable without a network connection, using the locally stored entries, while requests to the account API are never served from a cache.

#### Scenario: Opening with no connection
- **WHEN** a person who has loaded the application before opens it while offline
- **THEN** the interface loads, their entries are shown, and edits are saved on the device

#### Scenario: API responses are not cached
- **WHEN** the application requests data from the account API
- **THEN** the response comes from the network, never from a stored copy

### Requirement: Updates never interrupt editing
A new version of the application SHALL be fetched in the background and SHALL take effect only on the next full open of the application, without forcing a reload of a running session.

#### Scenario: New version deployed while the app is open
- **WHEN** a new version is deployed while a person has the app open and is editing a day
- **THEN** the open session continues unchanged and the new version is used the next time the app is opened

### Requirement: Durable local storage
The application SHALL ask the browser to keep its local storage durable, without prompting the person, so entries are less likely to be evicted when the device is low on space.

#### Scenario: Browser supports durable storage
- **WHEN** the application starts in a browser that supports durable storage requests
- **THEN** it requests durable storage without showing any interface
