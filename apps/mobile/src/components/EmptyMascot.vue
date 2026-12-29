<template>
  <!-- The Poopal mascot as an outline, shrugging with a puzzled look and a question mark, for empty lists
       (FR-004d). It is stroked in the current text color, so it follows light and dark mode, and it is
       decoration only: the message beside it says the same. -->
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 200 184"
    fill="none"
    stroke="currentColor"
    stroke-width="4"
    stroke-linecap="round"
    stroke-linejoin="round"
    data-testid="empty-mascot"
    aria-hidden="true"
  >
    <!-- The body: three swirls and a tip, with the folds between them. -->
    <path
      d="M52 152C30 152 24 128 40 118C30 104 42 88 58 90C52 74 66 60 82 62C82 46 96 36 108 34C112 28 110 22 106 18C122 20 132 34 126 48C140 52 146 66 140 78C158 80 166 96 156 110C176 116 178 146 152 152Q102 158 52 152Z"
    />
    <path d="M48 118C56 122 64 124 72 124" />
    <path d="M128 123C138 122 147 117 154 111" />
    <path d="M62 90C88 96 116 96 139 80" />
    <path d="M84 62C96 66 112 64 125 50" />
    <!-- A puzzled look: eyes turned up toward the question mark, one brow raised, a small round mouth. -->
    <ellipse cx="86" cy="114" rx="7" ry="9" />
    <ellipse cx="114" cy="114" rx="7" ry="9" />
    <circle cx="89" cy="110" r="3" fill="currentColor" stroke="none" />
    <circle cx="117" cy="110" r="3" fill="currentColor" stroke="none" />
    <path d="M77 99Q84 93 92 97" />
    <path d="M108 98Q115 97 122 100" />
    <circle cx="100" cy="134" r="4.5" />
    <!-- A shrug: each arm is a short tube from the body, ending in an open mitten with the palm up, the
         fingers pointing out, and the thumb raised. -->
    <path d="M41 122C33 124 27 120 24 113" />
    <path d="M40 132C30 134 21 128 18 118" />
    <path
      d="M18 118C12 119 6 117 5 114C4 111 7 109 11 109C15 109 18.5 108 19.5 105.5C20.5 101.5 25 100.5 26 104C27 107 26 110 24 113"
    />
    <path d="M159 122C167 124 173 120 176 113" />
    <path d="M160 132C170 134 179 128 182 118" />
    <path
      d="M182 118C188 119 194 117 195 114C196 111 193 109 189 109C185 109 181.5 108 180.5 105.5C179.5 101.5 175 100.5 174 104C173 107 174 110 176 113"
    />
    <!-- Feet, and a dotted ground line. -->
    <path d="M78 153V158A8 8 0 0 0 94 158V154" />
    <path d="M106 154V158A8 8 0 0 0 122 158V153" />
    <path d="M58 176H142" stroke-dasharray="2 8" />
    <!-- The question mark. -->
    <path d="M150 28C150 20 162 20 162 28C162 33 156 33 156 39" />
    <circle cx="156" cy="46" r="2" fill="currentColor" stroke="none" />
  </svg>
</template>
