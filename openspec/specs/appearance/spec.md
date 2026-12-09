# appearance Specification

## Purpose

TBD - created by archiving change add-dark-theme. Update Purpose after archive.

## Requirements

### Requirement: Light and dark themes
The application SHALL provide a light theme and a dark theme covering every screen and control, with text and interface contrast that remains readable in both. Native form controls and scrollbars SHALL follow the active theme.

#### Scenario: Dark theme
- **WHEN** the dark theme is active
- **THEN** the timeline, day editor, settings sheet and sign-in screens use dark backgrounds with light text, and the due and priority lanes, weekend rows and Today row remain clearly distinguishable

#### Scenario: Light theme
- **WHEN** the light theme is active
- **THEN** the application looks as it does today apart from the colour changes this specification defines

### Requirement: Follow the device setting by default
Unless the person chose otherwise, the application SHALL use the theme the device or browser prefers, and SHALL switch when that preference changes while the application is open.

#### Scenario: First visit on a dark-mode device
- **WHEN** a person who never chose a theme opens the application on a device set to dark mode
- **THEN** the dark theme is shown

#### Scenario: Device setting changes while open
- **WHEN** the device switches between light and dark while the application follows the device setting
- **THEN** the application changes theme without a reload

### Requirement: Manual theme choice
The person SHALL be able to choose System, Light or Dark. The choice SHALL be remembered on that device only, SHALL take precedence over the device setting while it is Light or Dark, and SHALL not require an account.

#### Scenario: Overriding the device setting
- **WHEN** the person chooses Light on a device set to dark mode
- **THEN** the light theme is shown and stays after reloading the application

#### Scenario: Returning to the device setting
- **WHEN** the person chooses System after choosing Light or Dark
- **THEN** the application follows the device setting again

#### Scenario: Choice is per device
- **WHEN** the person chooses a theme on one device
- **THEN** their other devices are not changed

### Requirement: No flash of the wrong theme
The chosen theme SHALL be applied before the first paint, and the browser's address-bar colour SHALL match the active theme.

#### Scenario: Reload with a saved dark choice
- **WHEN** the application loads with Dark saved on a light-mode device
- **THEN** the first painted frame is already dark and the browser bar colour is dark

### Requirement: Neutral controls
Buttons and keyboard focus indicators SHALL use neutral colours (black on white in the light theme, white on black in the dark theme) and no blue accent, while destructive controls SHALL use a single danger red.

#### Scenario: Primary button
- **WHEN** a primary button is shown, for example while signing in
- **THEN** it is neutral black with white text in the light theme and white with black text in the dark theme

#### Scenario: Keyboard focus
- **WHEN** a control receives keyboard focus
- **THEN** a visible neutral focus indicator is shown around it
