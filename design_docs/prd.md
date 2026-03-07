# Labeler
Labeler is a browser extension tool to help manage logged in sessions of webapp based services for users that have many accounts, environments, user profiles, etc.. 

The primary good of the tool is to give the end user of a webapp based service additional information about the webapp that might be helpful to the end user. 

The tools should help answer questions such as below by visually updating the page. 
* what environment am I currently in?
* which account am I in? 
* what customer account am I using? 

Visually, this tool will enabled users to
* add banners with message
* rename tabs
* configure the color of the tabs and banners
* configure the location of the banners
    * top
    * bottom 
    * corners 

This tool will only work with data that is available within the browser itself. (starting with the below, but should be extensible to other areas)
* urls
* sessions storage
* local storage

## Page design 

### home
┌──────────────────────────┐
│ Labeler             +New │
│ ┌──────────────────────┐ │
│ │ Search               │ │
│ └──────────────────────┘ │
│ Labels                   │
│ ┌──────────────────────┐ │
│ │ABC  url           ...│ │
│ └──────────────────────┘ │
│ ┌──────────────────────┐ │
│ │XYZ                   │ │
│ └──────────────────────┘ │
│ ┌──────────────────────┐ │
│ │etc                   │ │
│ └──────────────────────┘ │
│ ┌──────────────────────┐ │
│ │...                   │ │
│ └──────────────────────┘ │
│                          │
┌──────────────────────────┐
│                          │
│                          │
└──────────────────────────┘
### Create/edit label
Each label should have a user defined name
All labels will be triggered from a regex of a url

Labels should have multiple steps 
* Data Selector
* Transformer
* filter
* Action

#### Data Selector(s)
`Data Selector` are used to select the data from the webapp's data. Current options are 
* urls
* sessions storage
* local storage
#### Transformer(s)
`Transformers` are used to 
#### Action(s)
