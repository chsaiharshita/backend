require('dotenv').config();

const servers = JSON.parse(process.env.SWAGGER_SERVERS);

const swaggerSpec = {
  openapi: "3.0.3",
  info: {
    title: "P0 server",
    version: "1.0.0",
    description: "Node.js API with Swagger docs"
  },
  servers: servers,
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT"
      }
    }
  },
  paths: {
    // -------------------- Data Insert --------------------
    "/api/data": {
      post: {
        summary: "Insert data into Postgres and MongoDB",
        tags: ["Data"],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["pname", "cno", "data"],
                properties: {
                  pname: { type: "string", example: "p0" },
                  cno: { type: "string", example: "c1" },
                  data: { type: "object", example: { field1: "value1", field2: "value2" } }
                }
              }
            }
          }
        },
        responses: {
          "201": {
            description: "Data inserted successfully",
            content: {
              "application/json": {
                example: {
                  message: "Inserted into MongoDB and Postgres",
                  postgres: { id: 1, pname: "p0", cno: "c1", data: { field1: "value1" } },
                  mongodb: { _id: "64f123abc", pname: "p0", cno: "c1", data: { field1: "value1" } }
                }
              }
            }
          },
          "400": { description: "Missing required fields", content: { "application/json": { example: { error: "pname, cno, and data are required" } } } },
          "500": { description: "Internal server error", content: { "application/json": { example: { error: "Internal server error" } } } }
        }
      }
    },

    // -------------------- Public Fetch --------------------
    "/api/{pname}": {
      get: {
        summary: "Fetch project or component data (public, no token)",
        tags: ["Data"],
        parameters: [
          { name: "pname", in: "path", required: true, schema: { type: "string" }, description: "Project name (e.g. p0) or component name (e.g. p0c003)" }
        ],
        "responses": {
  "200": {
    "description": "Success - returns either a project or a component",
    "content": {
      "application/json": {
        "examples": {
          "project": {
            "summary": "Project response",
            "value": {
              "pname": "p0",
              "pdomain": "example_domain",
              "ptitle": "Project Title",
              "a": [
                { "aname": "field1", "avalue": "value1" },
                { "aname": "field2", "avalue": "value2" }
              ]
            }
          },
          "component": {
            "summary": "Component response",
            "value": {
              "pname": "p0c003",
              "pdomain": "example_domain",
              "ptitle": null,
              "a": [
                { "aname": "field1", "avalue": "value1" },
                { "aname": "field2", "avalue": "value2" }
              ]
            }
          }
        }
      }
    }
  },
  "400": {
    "description": "Invalid pname or missing pname",
    "content": {
      "application/json": {
        "examples": {
          "missing": {
            "summary": "pname missing",
            "value": { "error": "No project or component name provided." }
          },
          "invalidFormat": {
            "summary": "Invalid format",
            "value": { "error": "Enter a valid project or component name." }
          },
          "invalidProject": {
            "summary": "Project not in list",
            "value": { "error": "Invalid project name. Please enter a valid project name." }
          },
          "invalidComponent": {
            "summary": "Component not in list",
            "value": { "error": "Invalid component name. Please enter a valid component name." }
          }
        }
      }
    }
  },
  "404": {
    "description": "Project or component not found",
    "content": {
      "application/json": {
        "examples": {
          "projectNotFound": {
            "summary": "Project not found",
            "value": { "error": "No data found for this project." }
          },
          "componentNotFound": {
            "summary": "Component not found",
            "value": { "error": "No data found for this component." }
          }
        }
      }
    }
  },
  "500": {
    "description": "Unexpected server error",
    "content": {
      "application/json": {
        "examples": {
          "serverError": {
            "summary": "Unexpected server error",
            "value": { "error": "Unexpected server error" }}}}}}}
          }},

    // -------------------- Protected Project CRUD --------------------
    // -------------------- Auth Endpoints --------------------
    
"/api/auth/siteadmin/json": {
  post: {
    summary: "Upload JSON file (Admin only)",
    tags: ["Auth"],
    security: [{ bearerAuth: [] }],

    parameters: [
      {
        name: "x-pname",
        in: "header",
        required: true,
        schema: { type: "string", example: "p0ac141" },
        description: "Project name required by token middleware"
      },
      {
        name: "pname",
        in: "query",
        required: true,
        schema: { type: "string", example: "p0ac141" },
        description: "Target project name"
      }
    ],

    requestBody: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            properties: {
              jsonFile: {
                type: "string",
                format: "binary",
                description: "JSON file containing project data"
              }
            }
          }
        }
      }
    },

    responses: {
      "200": { description: "JSON uploaded successfully" },
      "400": { description: "Missing pname" },
      "401": { description: "Invalid or missing token" }
    }
  }
},

"/api/auth/siteadmin/image": {
  post: {
    summary: "Upload one or multiple images (siteadmin only)",
    tags: ["Auth"],
    security: [{ bearerAuth: [] }],

    parameters: [
      {
        name: "x-pname",
        in: "header",
        required: true,
        schema: { type: "string", example: "p0ac141" },
        description: "Project name required for token validation"
      },
      {
        name: "pname",
        in: "query",
        required: true,
        schema: { type: "string", example: "p0ac141" },
        description: "Project to which images will be uploaded"
      }
    ],

    requestBody: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            properties: {
              images: {
                type: "array",
                items: { type: "string", format: "binary" },
                description: "Upload up to 10 images"
              }
            }
          }
        }
      }
    },

    responses: {
      "200": {
        description: "Images uploaded successfully",
        content: {
          "application/json": {
            example: [
              {
                type: "image",
                filename: "banner1.png",
                contentType: "image/png",
                path: "uploads/1731505358264-banner1.png",
                uploadedAt: "2025-01-18T10:10:12.123Z"
              }
            ]
          }
        }
      },
      "400": {
        description: "Bad request",
        content: {
          "application/json": {
            examples: {
              noImages: { value: { error: "No images provided." } },
              invalidType: { value: { error: "Invalid image type. Only JPG, PNG, or GIF allowed." } },
              missingPname: { value: { error: "Missing pname" } }
            }
          }
        }
      },
      "401": {
        description: "Unauthorized",
        content: {
          "application/json": {
            example: { error: "Invalid or expired token" }
          }
        }
      },
      "403": {
        description: "Role error",
        content: {
          "application/json": {
            example: { error: "Access denied: insufficient role" }
          }
        }
      },
      "500": {
        description: "Server error",
        content: {
          "application/json": {
            example: { error: "Failed to process image upload." }
          }
        }
      }
    }
  }
},

   




 "/api/auth/login": {
  post: {
    summary: "Admin login to generate JWT token (with CAPTCHA verification)",
    tags: ["Auth"],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["username", "password", "captcha", "captchaId"],
            properties: {
              username: { type: "string", example: "admin1" },
              password: { type: "string", example: "admin@123" },
              captcha: { type: "string", example: "A7B9C" },
              captchaId: { type: "string", example: "123e4567-e89b-12d3-a456-426614174000" }
            }
          }
        }
      }
    },
    responses: {
      "200": {
        description: "Login successful",
        content: {
          "application/json": {
            example: {
              message: "Admin login successful",
              pname: "p0",
              username: "admin1",
              token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
            }
          }
        }
      },
      "400": {
        description: "Missing or invalid request parameters (e.g. captcha or credentials missing)",
        content: {
          "application/json": {
            examples: {
              missingCredentials: { value: { error: "Username or password missing" } },
              missingCaptcha: { value: { message: "Captcha is required" } },
              expiredCaptcha: { value: { message: "Captcha expired or invalid" } }
            }
          }
        }
      },
      "401": {
        description: "Invalid credentials or CAPTCHA verification failed",
        content: {
          "application/json": {
            examples: {
              invalidCaptcha: { value: { message: "Invalid CAPTCHA" } },
              invalidCredentials: { value: { error: "Invalid credentials" } }
            }
          }
        }
      },
      "500": {
        description: "Server error during login",
        content: {
          "application/json": {
            example: { error: "Login failed" }
          }
        }
      }
    }
  }
},

"/api/auth/nodeAdmin": {
  get: {
    summary: "Fetch project components (auth required)",
    tags: ["Auth"],
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "x-pname",
        in: "header",
        required: true,
        schema: { type: "string" },
        description: "Project name"
      },
{
        name: "pname",
        in: "query",
        required: true,
        schema: { type: "string" },
        description: "Project name whose components should be fetched"
      }
      
    ],
    responses: {
      "200": {
        description: "List of authorized components returned",
        content: {
          "application/json": {
            example: [
              {
                _id: "671a3ef9c7a2f001234abcd",
                pname: "p0ac141",
                ptitle: "Authentication Component",
                a: [{ aname: "field1", avalue: "value1" }]
              },
              {
                _id: "671a3ef9c7a2f001234abce",
                pname: "p0ac142",
                ptitle: "Authorization Component",
                a: [{ aname: "field2", avalue: "value2" }]
              }
            ]
          }
        }
      },
      "400": {
        description: "Missing pname",
        content: {
          "application/json": {
            example: { error: "pname is required" }
          }
        }
      },
      "401": {
        description: "Unauthorized",
        content: {
          "application/json": {
            example: { error: "No token provided or invalid token" }
          }
        }
      },
      "500": {
        description: "Server error",
        content: {
          "application/json": {
            example: { error: "Failed to fetch data" }
          }
        }
      }
    }
  }
},
"/api/auth/nodeAdmin/{pname}": {
  post: {
    summary: "Add new item to a project (auth required)",
    tags: ["Auth"],
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "x-pname",
        in: "header",
        required: true,
        schema: { type: "string" },
        description: "Project name (e.g., p0ac141)"
      }
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["aname"],
            properties: {
              title: {
                type: "string",
                maxLength: 100,
                description: "Optional project title (max 100 chars)"
              },
              aname: {
                type: "string",
                maxLength: 500,
                description: "Attribute name (max 500 chars)"
              },
              avalue: {
                type: "string",
                description: "Attribute value"
              }
            }
          }
        }
      }
    },
    responses: {
      "200": {
        description: "Item added successfully",
        content: {
          "application/json": {
            example: {
              message: "Item added successfully",
              item: {
                _id: "6511a3ef9c7a2f001234abcd",
                aname: "field1",
                avalue: "value1"
              },
              title: "My Project Title"
            }
          }
        }
      },
      "400": {
        description: "Validation error",
        content: {
          "application/json": {
            example: { error: "Title cannot exceed 100 characters" }
          }
        }
      },
      "401": {
        description: "Unauthorized",
        content: {
          "application/json": {
            example: { error: "No token provided" }
          }
        }
      },
      "500": {
        description: "Server error",
        content: {
          "application/json": {
            example: { error: "Failed to add item" }
          }
        }
      }
    }
  },

  delete: {
    summary: "Delete a project (auth required)",
    tags: ["Auth"],
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: "pname",
        in: "path",
        required: true,
        schema: { type: "string" },
        description: "Project name to delete (e.g., p0ac141)"
      }
    ],
    responses: {
      "200": {
        description: "Project deleted successfully",
        content: {
          "application/json": {
            example: { message: "Project p0ac141 deleted" }
          }
        }
      },
      "401": {
        description: "Unauthorized",
        content: {
          "application/json": {
            example: { error: "No token provided or invalid token" }
          }
        }
      },
      "500": {
        description: "Server error",
        content: {
          "application/json": {
            example: { error: "Failed to delete project" }
          }
        }
      }
    }
  }
},

   
    "/api/auth/nodeAdmin/{pname}/{id}": {
      put: {
        summary: "Update project item (auth required)",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "pname", in: "path", required: true, schema: { type: "string" } },
          { name: "id", in: "path", required: true, schema: { type: "string" } }
        ],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { aname: { type: "string" }, avalue: { type: "string" } } } } } },
        responses: {
          "200": { description: "Item updated", content: { "application/json": { example: { _id: "6511a3ef9c7a2f001234abcd", aname: "title", avalue: "Updated Value" } } } },
          "401": { description: "Unauthorized", content: { "application/json": { example: { error: "Invalid or missing token" } } } },
          "404": { description: "Item not found", content: { "application/json": { example: { error: "Item not found" } } } }
        }
      },
      delete: {
        summary: "Delete project item (auth required)",
        tags: ["Auth"],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "pname", in: "path", required: true, schema: { type: "string" } },
          { name: "id", in: "path", required: true, schema: { type: "string" } }
        ],
        responses: {
          "200": { description: "Item deleted", content: { "application/json": { example: { message: "Item deleted successfully" } } } },
          "401": { description: "Unauthorized", content: { "application/json": { example: { error: "Invalid or missing token" } } } },
          "404": { description: "Item not found", content: { "application/json": { example: { error: "Item not found" } } } }
        }
      }
    },

      "/api/auth/generateToken": {
      post: {
        summary: "Generate JWT token for a project",
        tags: ["Auth Token"],
        requestBody: { required: true },
        responses: {
          "200": { description: "Token generated", content: { "application/json": { example: { pname: "p0", token: "eyJhb..." } } } },
          "400": { description: "Missing fields or unknown project", content: { "application/json": { example: { error: "Missing fields" } } } },
          "401": { description: "Invalid secret", content: { "application/json": { example: { error: "Invalid secret" } } } }
        }
      }
    },

    "/api/auth/verifyToken": {
      post: {
        summary: "Verify JWT token for a project",
        tags: ["Auth Token"],
        requestBody: { required: true },
        responses: {
          "200": { description: "Verification result", content: { "application/json": { example: { pname: "p0", valid: true } } } },
          "400": { description: "Missing fields", content: { "application/json": { example: { error: "Missing fields" } } } },
          "403": { description: "Secret mismatch", content: { "application/json": { example: { error: "Secret mismatch" } } } }
        }
      }
    }
  }


};


module.exports = swaggerSpec;
