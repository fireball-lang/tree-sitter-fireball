
/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

/**
 * @param {string} field_name
 * @param {RuleOrLiteral} rule
 * @returns {RuleOrLiteral}
 */
function comma_list(field_name, rule) {
  const item = field_name !== "" ? field(field_name, rule) : rule;

  return optional(seq(
    item,
    repeat(seq(
      ",",
      item,
    )),
    optional(","),
  ))
}

/**
 * @param {RuleOrLiteral} identifier
 * @returns {RuleOrLiteral}
 */
function path(identifier) {
    return seq(
      identifier,
      repeat(seq(
        "::",
        identifier,
      )),
    )
}

/**
 * @param {RuleOrLiteral} identifier
 * @param {RuleOrLiteral} type
 * @param {any} typeParamsRequireTurbofish
 * @returns {RuleOrLiteral}
 */
function identifier_path(identifier, type, typeParamsRequireTurbofish) {
  return path(seq(
    identifier,
    optional(seq(
      typeParamsRequireTurbofish ? seq(":", "[") : "[",
      comma_list("type_arg", type),
      "]",
    )),
  ))
}

const binary_integer = /0[bB][01_]+/
const hex_integer = /0[xX][0-9a-fA-F_]+/

const unsigned_integer = /[0-9][0-9_]*[uU]/
const signed_integer = /[0-9][0-9_]*/

const double = /[0-9][0-9_]*\.[0-9_]+([eE][+-]?[0-9_]+)?/
const float = /[0-9][0-9_]*\.[0-9_]+([eE][+-]?[0-9_]+)?[fF]/

const char = /'(?:[^'\\]|\\[^xX]|\\[xX][0-9a-fA-F]{2})'/
const string = /"([^"\\]|\\.)*"/

module.exports = grammar({
  name: "fireball",

  word: $ => $.identifier,

  extras: $ => [
    /\s/,
    $.comment,
  ],

  conflicts: $ => [
    [$._func_signature, $._type_identifier],
    [$.slice_type, $._type_identifier],
    [$.pointer_type, $._type_identifier],
    [$.reference_type, $._type_identifier],
    [$.identifier_type, $._type_identifier],
  ],

  supertypes: $ => [
    $.decl,
    $.stmt,
    $.expr,
    $.type,
  ],

  rules: {
    source_file: $ => choice(
      repeat1(choice(
        prec(1, $.decl),
        $.type,
      )),

      // Partial snippets used for hover highlighting.
      $.hover_snippet,
    ),

    // Declarations

    decl: $ => choice(
      $.mod,
      $.import,
      $.type_alias,
      $.struct,
      $.enum,
      $.union,
      $.interface,
      $.impl,
      $.const,
      $.global_var,
      $.func,
    ),

    mod: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      "mod",
      field("path", path($.identifier)),
      ";",
    ),

    import: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      "import",
      field("path", path($.identifier)),
      optional(seq(
        "::",
        "{",
        comma_list("symbol", $.identifier),
        "}",
      )),
      optional(seq(
        "as",
        field("name", $.identifier),
      )),
      ";",
    ),

    type_alias: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._type_alias_signature,
      "=",
      field("type", $.type),
      ";",
    ),

    _type_alias_signature: $ => seq(
      "type",
      field("name", $.identifier),
      optional(seq(
        "[",
        comma_list("type_param", $.type_param),
        "]",
      )),
    ),

    struct: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._struct_header,
      "{",
      comma_list("field", $.field),
      "}",
    ),

    _struct_header: $ => seq(
      "struct",
      field("name", $.identifier),
      optional(seq(
        "[",
        comma_list("type_param", $.type_param),
        "]",
      )),
    ),

    field: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      choice(
        seq("pub", field("name", choice($.identifier, alias("pub", $.identifier)))),
        field("name", choice($.identifier, alias("pub", $.identifier))),
      ),
      ":",
      field("type", $.type),
    ),

    enum: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._enum_header,
      "{",
      comma_list("case", $.enum_case),
      "}",
    ),

    _enum_header: $ => seq(
      "enum",
      field("name", $.identifier),
      optional(seq(
        ":",
        field("type", $.type),
      )),
    ),

    enum_case: $ => seq(
      field("name", $.identifier),
      optional(seq(
        "=",
        field("value", $.expr),
      )),
    ),

    union: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._union_header,
      "{",
      repeat(field("case", $.union_case)),
      "}",
    ),

    _union_header: $ => seq(
      "union",
      field("name", $.identifier),
      optional(seq(
        "[",
        comma_list("type_param", $.type_param),
        "]",
      )),
    ),

    union_case: $ => seq(
      field("name", $.identifier),
      optional(seq(
        "{",
        comma_list("field", $.union_case_field),
        "}",
      )),
      ";"
    ),

    union_case_field: $ => seq(
      field("name", $.identifier),
      ":",
      field("type", $.type),
    ),

    interface: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._interface_header,
      "{",
      repeat(choice(
        field("assoc_type", $.associated_type),
        field("assoc_const", $.associated_const),
        field("func", $.func),
      )),
      "}",
    ),

    _interface_header: $ => seq(
      "interface",
      field("name", $.identifier),
      optional(seq(
        "[",
        comma_list("type_param", $.type_param),
        "]",
      )),
      optional(seq(
        ":",
        comma_list("dependency", $.type),
      )),
    ),

    impl: $ => prec(1, seq(
      field("attr_group", repeat($.attribute_group)),
      "impl",
      optional(seq(
        "[",
        comma_list("type_param", $.type_param),
        "]",
      )),
      field("type", $.type),
      optional(seq(
        ":",
        field("interface", $.identifier_type),
      )),
      "{",
      repeat(choice(
        field("assoc_type", $.associated_type),
        field("assoc_const", $.associated_const),
        field("func", $.func),
      )),
      "}",
    )),

    associated_type: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      "type",
      field("name", $.identifier),
      optional(seq(
        "=",
        field("type", $.type),
      )),
      ";",
    ),

    associated_const: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      "const",
      field("name", $.identifier),
      optional(seq(
        ":",
        field("type", $.type),
      )),
      optional(seq(
        "=",
        field("value", $.expr),
      )),
      ";",
    ),

    const: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._const_signature,
      "=",
      field("value", $.expr),
      ";",
    ),

    _const_signature: $ => seq(
      "const",
      field("name", $.identifier),
      optional(seq(
        ":",
        field("type", $.type),
      )),
    ),

    global_var: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._global_var_signature,
      ";",
    ),

    _global_var_signature: $ => seq(
      "var",
      field("name", $.identifier),
      optional(seq(
        ":",
        field("type", $.type),
      )),
      optional(seq(
        "=",
        field("initializer", $.expr),
      )),
    ),

    func: $ => seq(
      field("attr_group", repeat($.attribute_group)),
      optional("pub"),
      $._func_signature,
      choice(
        field("body", $.block),
        ";",
      ),
    ),

    _func_signature: $ => seq(
      "func",
      field("name", $.identifier),
      optional(seq(
        "[",
        comma_list("type_param", $.type_param),
        "]",
      )),
      "(",
      choice(
        seq(
          field("receiver", seq(
            optional("mut"),
            $.identifier,
          )),
          optional(seq(
            ",",
            comma_list("param", choice($.param, "...")),
          )),
        ),
        comma_list("param", choice($.param, "...")),
      ),
      ")",
      field("returns", optional($.type)),
    ),

    param: $ => seq(
      optional(seq(
        field("name", choice(
          $.identifier,
          alias("mut", $.identifier),
          alias("func", $.identifier),
        )),
        ":",
      )),
      field("type", $.type),
    ),

    type_param: $ => seq(
      field("name", $.identifier),
      optional(seq(
        ":",
        field("constraint", $.type),
        repeat(seq(
          "+",
          field("constraint", $.type),
        )),
      )),
    ),

    // Statements

    stmt: $ => choice(
      $.block,
      $.expression,
      $.var,
      $.if,
      $.match,
      $.while,
      $.for,
      $.for_each,
      $.defer,
      $.return,
      $.break,
      $.continue,
    ),

    block: $ => seq(
      "{",
      field("stmt", repeat($.stmt)),
      "}",
    ),

    expression: $ => seq(
      field("expr", $.expr),
      ";",
    ),

    var: $ => seq(
      "var",
      field("name", $.identifier),
      optional(seq(
        ":",
        field("type", $.type),
      )),
      optional(seq(
        "=",
        field("initializer", $.expr),
      )),
      ";",
    ),

    if: $ => prec.right(seq(
      "if",
      "(",
      field("condition", $.expr),
      ")",
      field("if_true", $.stmt),
      optional(seq(
        "else",
        field("if_false", $.stmt),
      )),
    )),

    match: $ => seq(
      "match",
      "(",
      field("value", $.expr),
      ")",
      "{",
      repeat(field("arm", $.arm)),
      "}",
    ),

    arm: $ => seq(
      comma_list("pattern", $.expr),
      "=>",
      field("body", $.stmt),
    ),

    while: $ => seq(
      "while",
      "(",
      field("condition", $.expr),
      ")",
      field("body", $.stmt),
    ),

    for: $ => seq(
      "for",
      "(",
      choice(field("initializer", $.stmt), ";"), // initializer
      optional(field("condition", $.expr)), ";", // condition
      optional(field("increment", $.expr)),      // increment
      ")",
      field("body", $.stmt),
    ),

    for_each: $ => seq(
      "for",
      "(",
      "var",
      field("binding_name", $.identifier),
      optional(seq(
        ":",
        field("binding_type", $.type),
      )),
      "in",
      field("expr", $.expr),
      ")",
      field("body", $.stmt),
    ),

    defer: $ => seq(
      "defer",
      field("stmt", $.stmt),
    ),

    return: $ => seq(
      "return",
      optional(field("value", $.expr)),
      ";",
    ),

    break: $ => seq(
      "break",
      ";",
    ),

    continue: $ => seq(
      "continue",
      ";",
    ),

    // Expressions

    expr: $ => choice(
      $.paren_expr,

      $.bool,
      $.number,
      $.char,
      $.string,
      $.null_expr,

      $.with_expr,
      $.struct_initializer,
      $.array_initializer,
      $.tuple_initializer,

      $.sizeof,
      $.alignof,
      $.offsetof,
      $.typeof,

      $.prefix_expr,
      $.postfix_expr,
      $.binary_expr,

      $.identifier_expr,
      $.index_expr,
      $.member_expr,
      $.call_expr,
      $.cast_expr
    ),

    paren_expr: $ => seq(
      "(",
      field("expr", $.expr),
      ")",
    ),

    bool: $ => choice("true", "false"),
    number: $ => choice(binary_integer, hex_integer, unsigned_integer, signed_integer, float, double),
    char: $ => char,
    string: $ => string,
    null_expr: $ => "null",

    struct_initializer: $ => seq(
      field("type", identifier_path($.identifier, $.type, true)),
      "{",
      comma_list("field", $.field_initializer),
      "}",
    ),

    with_expr: $ => seq(
      field("expr", $.expr),
      "with",
      "{",
      comma_list("field", $.field_initializer),
      "}",
    ),

    field_initializer: $ => seq(
      field("name", $.identifier),
      ":",
      field("value", $.expr),
    ),

    array_initializer: $ => seq(
      field("type", $.array_type),
      "{",
      comma_list("element", $.expr),
      "}",
    ),

    tuple_initializer: $ => seq(
      "(",
      field("value", $.expr),
      repeat1(seq(
        ",",
        field("value", $.expr),
      )),
      optional(","),
      ")",
    ),

    sizeof: $ => seq(
      "sizeof",
      "(",
      field("type", $.type),
      ")",
    ),

    alignof: $ => seq(
      "alignof",
      "(",
      field("type", $.type),
      ")",
    ),

    offsetof: $ => seq(
      "offsetof",
      "(",
      field("type", $.type),
      ",",
      field("field", $.identifier),
      ")",
    ),

    typeof: $ => seq(
      "typeof",
      "(",
      field("type", $.type),
      ")",
    ),

    prefix_expr: $ => prec(13, seq(
      choice("-", "!", "~", "++", "--", "&", "*"),
      field("expr", $.expr),
    )),

    postfix_expr: $ => prec(14, seq(
      field("expr", $.expr),
      choice("++", "--", "?", "..."),
    )),

    binary_expr: $ => choice(
      prec.right(1, seq(field("left", $.expr), choice("=", "+=", "-=", "*=", "/=", "%=", "<<=", ">>=", ">>>=", "|=", "^=", "&="), field("right", $.expr))),
      prec.left(2, seq(field("left", $.expr), "||", field("right", $.expr))),
      prec.left(3, seq(field("left", $.expr), "&&", field("right", $.expr))),
      prec.left(4, seq(field("left", $.expr), "|", field("right", $.expr))),
      prec.left(5, seq(field("left", $.expr), "^", field("right", $.expr))),
      prec.left(6, seq(field("left", $.expr), "&", field("right", $.expr))),
      prec.left(7, seq(field("left", $.expr), choice("==", "!="), field("right", $.expr))),
      prec.left(8, seq(field("left", $.expr), choice("<", "<=", ">", ">="), field("right", $.expr))),
      prec.left(9, seq(field("left", $.expr), "or", field("right", $.expr))),
      prec.left(10, seq(field("left", $.expr), choice("<<", ">>", ">>>"), field("right", $.expr))),
      prec.left(11, seq(field("left", $.expr), choice("+", "-"), field("right", $.expr))),
      prec.left(12, seq(field("left", $.expr), choice("*", "/", "%"), field("right", $.expr))),
    ),

    identifier_expr: $ => prec(15, identifier_path($.identifier, $.type, true)),

    index_expr: $ => prec(15, seq(
      field("expr", $.expr),
      "[",
      comma_list("index", $.expr),
      "]",
    )),

    member_expr: $ => prec(15, seq(
      field("expr", $.expr),
      ".",
      field("name", $.identifier),
      optional(seq(
        ":",
        "[",
        comma_list("type_arg", $.type),
        "]",
      )),
    )),

    call_expr: $ => prec(15, seq(
      field("callee", $.expr),
      "(",
      comma_list("arg", $.expr),
      ")",
    )),

    cast_expr: $ => prec(9, seq(
      field("expr", $.expr),
      "as",
      field("type", $.type),
    )),

    // Types

    type: $ => choice(
      $.primitive_type,
      $.array_type,
      $.tuple_type,
      $.reference_type,
      $.pointer_type,
      $.func_type,
      $.identifier_type,
      $.option_type,
      $.slice_type,
      $.variadic_type,
    ),

    primitive_type: $ => choice(
      "void",
      "bool",

      "u8",
      "u16",
      "u32",
      "u64",

      "i8",
      "i16",
      "i32",
      "i64",

      "f32",
      "f64",
    ),

    array_type: $ => seq(
      "[",
      field("size", $.number),
      "]",
      field("element", $.type),
    ),

    tuple_type: $ => seq(
      "(",
      comma_list("type", $.type),
      ")",
    ),

    reference_type: $ => prec.left(0, seq(
      field("mut", optional("mut")),
      "&",
      field("pointee", $.type),
    )),

    pointer_type: $ => prec.left(0, seq(
      field("mut", optional("mut")),
      "*",
      field("pointee", $.type),
    )),

    func_type: $ => prec.left(1, seq(
      "func",
      "(",
      comma_list("param", choice($.param, "...")),
      ")",
      field("returns", optional($.type)),
    )),

    _type_identifier: $ => choice(
      $.identifier,
      alias("func", $.identifier),
      alias("mut", $.identifier),
    ),

    identifier_type: $ => prec.left(choice(
      seq(
        field("mut", "mut"),
        field("path", identifier_path($._type_identifier, $.type, false)),
      ),
      field("path", identifier_path($._type_identifier, $.type, false)),
    )),

    option_type: $ => seq(
      "?",
      field("type", $.type),
    ),

    slice_type: $ => seq(
      field("mut", optional("mut")),
      "[",
      "]",
      field("type", $.type),
    ),

    variadic_type: $ => seq(
      "...",
      field("type", $.type),
    ),

    // Attributes

    attribute_group: $ => seq(
      "#",
      "[",
      comma_list("attr", $.attribute),
      "]",
    ),

    attribute: $ => choice(
      $.required_attribute,
      $.init_attribute,
      $.test_attribute,
      $.extern_attribute,
      $.link_name_attribute,
      $.intrinsic_attribute,
      $.repr_attribute,
      $.cfg_attribute,
      $.deprecated_attribute,
      $.derive_attribute,
    ),

    required_attribute: $ => "required",

    init_attribute: $ => "init",

    test_attribute: $ => seq(
      "test",
      optional(seq(
        "(",
        field("name", $.string),
        ")",
      )),
    ),

    extern_attribute: $ => "extern",

    link_name_attribute: $ => seq(
      "link_name",
      "(",
      field("name", $.string),
      ")",
    ),

    intrinsic_attribute: $ => seq(
      "intrinsic",
      "(",
      field("kind", choice(
        "syscall",
        "memcpy",
        "memmove",
        "memset",
        "volatile_read",
        "volatile_write",
      )),
      ")",
    ),

    repr_attribute: $ => seq(
      "repr",
      "(",
      field("layout", choice(
        "Fireball",
        "C",
        "Packed",
        "Union",
      )),
      ")",
    ),

    cfg_attribute: $ => seq(
      "cfg",
      "(",
      field("predicate", $.cfg_predicate),
      ")",
    ),

    deprecated_attribute: $ => seq(
      "deprecated",
      optional(seq(
        "(",
        field("message", $.string),
        ")",
      )),
    ),

    derive_attribute: $ => seq(
      "derive",
      "(",
      comma_list("interface", $.identifier),
      ")",
    ),

    // Cfg Predicates

    cfg_predicate: $ => choice(
      $.option_cfg,
      $.call_cfg,
    ),

    option_cfg: $ => seq(
      field("name", $.identifier),
      choice(
        "=",
        "!=",
      ),
      field("value", $.string),
    ),

    call_cfg: $ => seq(
      field("name", $.identifier),
      "(",
      comma_list("predicate", $.cfg_predicate),
      ")",
    ),

    // Hover

    hover_snippet: $ => choice(
      $.hover_func,
      $.hover_struct,
      $.hover_enum,
      $.hover_union,
      $.hover_interface,
      $.hover_type_alias,
      $.hover_const,
      $.hover_global_var,
      $.hover_type_param,
      $.hover_enum_case,
      $.hover_union_case,
    ),

    hover_func: $ => alias($._func_signature, $.func),
    hover_struct: $ => alias($._struct_header, $.struct),
    hover_enum: $ => alias($._enum_header, $.enum),
    hover_union: $ => alias($._union_header, $.union),
    hover_interface: $ => alias($._interface_header, $.interface),

    hover_type_alias: $ => alias(seq(
      $._type_alias_signature,
      optional(seq(
        "=",
        field("type", $.type),
      )),
    ), $.type_alias),

    hover_const: $ => alias(seq(
      $._const_signature,
      optional(seq(
        "=",
        field("value", $.expr),
      )),
    ), $.const),

    hover_global_var: $ => alias($._global_var_signature, $.global_var),

    hover_type_param: $ => alias(seq(
      field("name", $.identifier),
      ":",
      field("constraint", $.type),
      repeat(seq(
        "+",
        field("constraint", $.type),
      )),
    ), $.type_param),

    hover_enum_case: $ => seq(
      field("path", $.identifier_expr),
      "=",
      field("value", $.expr),
    ),

    hover_union_case: $ => seq(
      field("path", $.identifier_expr),
      "{",
      comma_list("field", $.hover_case_field),
      "}",
    ),

    hover_case_field: $ => seq(
      field("name", $.identifier),
      ":",
      field("type", $.type),
    ),

    // Other

    integer: $ => choice(binary_integer, hex_integer, unsigned_integer, signed_integer),

    identifier: $ => /[a-zA-Z_][a-zA-Z_0-9]*/,

    comment: $ => token(choice(
      seq("//", /.*/),
      seq("/*", /[^*]*\*+([^/*][^*]*\*+)*/, "/"),
    )),
  }
});
